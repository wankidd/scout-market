use anchor_lang::prelude::*;
use anchor_spl::associated_token::AssociatedToken;
use anchor_spl::token::{self, Mint, Token, TokenAccount, Transfer};

declare_id!("ScoutMkt1111111111111111111111111111111111");

/// Minimum bounty window. 30s in release; 2s under `test` feature for faster local tests.
#[cfg(feature = "test")]
pub const MIN_WINDOW_SECS: i64 = 2;
#[cfg(not(feature = "test"))]
pub const MIN_WINDOW_SECS: i64 = 30;

pub const MAX_REWARD: u64 = 1_000_000_000; // 1000 test USDC (6 decimals)
pub const MAX_SUBMISSIONS: u16 = 32;

#[program]
pub mod scout_market {
    use super::*;

    pub fn initialize(ctx: Context<Initialize>, settle_grace_secs: i64) -> Result<()> {
        let cfg = &mut ctx.accounts.config;
        cfg.authority = ctx.accounts.authority.key();
        cfg.mint = ctx.accounts.mint.key();
        cfg.settle_grace_secs = settle_grace_secs;
        cfg.bounty_counter = 0;
        cfg.bump = ctx.bumps.config;
        Ok(())
    }

    pub fn post_bounty(
        ctx: Context<PostBounty>,
        spec_hash: [u8; 32],
        k: u8,
        reward: u64,
        closes_at: i64,
    ) -> Result<()> {
        require!(k >= 1 && k <= 10, ScoutError::InvalidParams);
        require!(reward > 0 && reward <= MAX_REWARD, ScoutError::RewardTooLarge);
        let now = Clock::get()?.unix_timestamp;
        require!(
            closes_at >= now + MIN_WINDOW_SECS && closes_at <= now + 7 * 86400,
            ScoutError::InvalidParams
        );

        let cfg = &mut ctx.accounts.config;
        cfg.bounty_counter = cfg
            .bounty_counter
            .checked_add(1)
            .ok_or(ScoutError::InvalidParams)?;
        let id = cfg.bounty_counter;

        let bounty = &mut ctx.accounts.bounty;
        bounty.id = id;
        bounty.poster = ctx.accounts.poster.key();
        bounty.vault = ctx.accounts.vault.key();
        bounty.reward = reward;
        bounty.spec_hash = spec_hash;
        bounty.k = k;
        bounty.closes_at = closes_at;
        bounty.status = 0;
        bounty.winner = Pubkey::default();
        bounty.payout = 0;
        bounty.snapshot_hash = [0u8; 32];
        bounty.result_hash = [0u8; 32];
        bounty.submissions = 0;
        bounty.created_at = now;
        bounty.settled_at = 0;
        bounty.bump = ctx.bumps.bounty;

        let cpi = CpiContext::new(
            ctx.accounts.token_program.to_account_info(),
            Transfer {
                from: ctx.accounts.poster_ata.to_account_info(),
                to: ctx.accounts.vault.to_account_info(),
                authority: ctx.accounts.poster.to_account_info(),
            },
        );
        token::transfer(cpi, reward)?;

        emit!(BountyPosted {
            bounty: bounty.key(),
            id,
            poster: bounty.poster,
            reward,
            closes_at,
        });
        Ok(())
    }

    pub fn submit(ctx: Context<Submit>, answer_hash: [u8; 32]) -> Result<()> {
        let bounty = &mut ctx.accounts.bounty;
        require!(bounty.status == 0, ScoutError::AlreadySettled);
        let now = Clock::get()?.unix_timestamp;
        require!(now < bounty.closes_at, ScoutError::Closed);
        require!(
            bounty.submissions < MAX_SUBMISSIONS,
            ScoutError::TooManySubmissions
        );

        let sub = &mut ctx.accounts.submission;
        sub.bounty = bounty.key();
        sub.agent = ctx.accounts.agent.key();
        sub.answer_hash = answer_hash;
        sub.submitted_at = now;
        sub.slot = Clock::get()?.slot;
        sub.bump = ctx.bumps.submission;

        bounty.submissions = bounty
            .submissions
            .checked_add(1)
            .ok_or(ScoutError::InvalidParams)?;

        let profile = &mut ctx.accounts.agent_profile;
        if profile.agent == Pubkey::default() {
            profile.agent = ctx.accounts.agent.key();
            profile.submissions = 0;
            profile.wins = 0;
            profile.total_won = 0;
            profile.bump = ctx.bumps.agent_profile;
        }
        profile.submissions = profile
            .submissions
            .checked_add(1)
            .ok_or(ScoutError::InvalidParams)?;

        emit!(AnswerSubmitted {
            bounty: bounty.key(),
            agent: sub.agent,
            answer_hash,
        });
        Ok(())
    }

    pub fn cancel(ctx: Context<Cancel>) -> Result<()> {
        let bounty = &mut ctx.accounts.bounty;
        require!(bounty.status == 0, ScoutError::AlreadySettled);
        require!(bounty.submissions == 0, ScoutError::HasSubmissions);

        let id_bytes = bounty.id.to_le_bytes();
        let seeds: &[&[u8]] = &[b"bounty", id_bytes.as_ref(), &[bounty.bump]];
        let signer = &[seeds];
        let cpi = CpiContext::new_with_signer(
            ctx.accounts.token_program.to_account_info(),
            Transfer {
                from: ctx.accounts.vault.to_account_info(),
                to: ctx.accounts.poster_ata.to_account_info(),
                authority: bounty.to_account_info(),
            },
            signer,
        );
        token::transfer(cpi, bounty.reward)?;
        bounty.status = 3;
        emit!(BountyCancelled {
            bounty: bounty.key(),
        });
        Ok(())
    }

    pub fn settle(
        ctx: Context<Settle>,
        payout_bps: u16,
        snapshot_hash: [u8; 32],
        result_hash: [u8; 32],
    ) -> Result<()> {
        let bounty = &mut ctx.accounts.bounty;
        require!(bounty.status == 0, ScoutError::AlreadySettled);
        let now = Clock::get()?.unix_timestamp;
        require!(now >= bounty.closes_at, ScoutError::NotClosedYet);
        require!(payout_bps <= 10_000, ScoutError::InvalidParams);

        let payout: u64 = (bounty.reward as u128)
            .checked_mul(payout_bps as u128)
            .ok_or(ScoutError::InvalidParams)?
            .checked_div(10_000u128)
            .ok_or(ScoutError::InvalidParams)? as u64;
        let remainder = bounty
            .reward
            .checked_sub(payout)
            .ok_or(ScoutError::InvalidParams)?;

        let id_bytes = bounty.id.to_le_bytes();
        let seeds: &[&[u8]] = &[b"bounty", id_bytes.as_ref(), &[bounty.bump]];
        let signer = &[seeds];

        if payout > 0 {
            require!(
                ctx.accounts.winner_submission.bounty == bounty.key(),
                ScoutError::NoWinnerAccount
            );
            require!(
                ctx.accounts.winner_ata.owner == ctx.accounts.winner_submission.agent,
                ScoutError::NoWinnerAccount
            );
            let cpi = CpiContext::new_with_signer(
                ctx.accounts.token_program.to_account_info(),
                Transfer {
                    from: ctx.accounts.vault.to_account_info(),
                    to: ctx.accounts.winner_ata.to_account_info(),
                    authority: bounty.to_account_info(),
                },
                signer,
            );
            token::transfer(cpi, payout)?;

            let profile = &mut ctx.accounts.winner_profile;
            profile.wins = profile.wins.checked_add(1).ok_or(ScoutError::InvalidParams)?;
            profile.total_won = profile
                .total_won
                .checked_add(payout)
                .ok_or(ScoutError::InvalidParams)?;
            bounty.winner = ctx.accounts.winner_submission.agent;
        }

        if remainder > 0 {
            let cpi = CpiContext::new_with_signer(
                ctx.accounts.token_program.to_account_info(),
                Transfer {
                    from: ctx.accounts.vault.to_account_info(),
                    to: ctx.accounts.poster_ata.to_account_info(),
                    authority: bounty.to_account_info(),
                },
                signer,
            );
            token::transfer(cpi, remainder)?;
        }

        bounty.payout = payout;
        bounty.snapshot_hash = snapshot_hash;
        bounty.result_hash = result_hash;
        bounty.settled_at = now;
        bounty.status = if payout_bps == 0 { 2 } else { 1 };

        emit!(BountySettled {
            bounty: bounty.key(),
            winner: bounty.winner,
            payout,
            snapshot_hash,
            result_hash,
        });
        Ok(())
    }

    pub fn reclaim(ctx: Context<Reclaim>) -> Result<()> {
        let bounty = &mut ctx.accounts.bounty;
        require!(bounty.status == 0, ScoutError::AlreadySettled);
        let now = Clock::get()?.unix_timestamp;
        let grace = ctx.accounts.config.settle_grace_secs;
        require!(
            now >= bounty.closes_at.checked_add(grace).ok_or(ScoutError::InvalidParams)?,
            ScoutError::GraceNotElapsed
        );

        let id_bytes = bounty.id.to_le_bytes();
        let seeds: &[&[u8]] = &[b"bounty", id_bytes.as_ref(), &[bounty.bump]];
        let signer = &[seeds];
        let cpi = CpiContext::new_with_signer(
            ctx.accounts.token_program.to_account_info(),
            Transfer {
                from: ctx.accounts.vault.to_account_info(),
                to: ctx.accounts.poster_ata.to_account_info(),
                authority: bounty.to_account_info(),
            },
            signer,
        );
        token::transfer(cpi, bounty.reward)?;
        bounty.status = 2;
        Ok(())
    }
}

#[derive(Accounts)]
pub struct Initialize<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    /// CHECK: verifier authority pubkey stored as-is
    pub authority: UncheckedAccount<'info>,
    pub mint: Account<'info, Mint>,
    #[account(
        init,
        payer = payer,
        space = 8 + Config::SIZE,
        seeds = [b"config"],
        bump
    )]
    pub config: Account<'info, Config>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct PostBounty<'info> {
    #[account(mut)]
    pub poster: Signer<'info>,
    #[account(mut, seeds = [b"config"], bump = config.bump)]
    pub config: Account<'info, Config>,
    #[account(
        init,
        payer = poster,
        space = 8 + Bounty::SIZE,
        seeds = [b"bounty", (config.bounty_counter + 1).to_le_bytes().as_ref()],
        bump
    )]
    pub bounty: Account<'info, Bounty>,
    #[account(
        init,
        payer = poster,
        associated_token::mint = mint,
        associated_token::authority = bounty
    )]
    pub vault: Account<'info, TokenAccount>,
    #[account(
        mut,
        constraint = poster_ata.owner == poster.key(),
        constraint = poster_ata.mint == config.mint
    )]
    pub poster_ata: Account<'info, TokenAccount>,
    #[account(address = config.mint)]
    pub mint: Account<'info, Mint>,
    pub token_program: Program<'info, Token>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct Submit<'info> {
    #[account(mut)]
    pub agent: Signer<'info>,
    #[account(mut, seeds = [b"bounty", bounty.id.to_le_bytes().as_ref()], bump = bounty.bump)]
    pub bounty: Account<'info, Bounty>,
    #[account(
        init,
        payer = agent,
        space = 8 + Submission::SIZE,
        seeds = [b"sub", bounty.key().as_ref(), agent.key().as_ref()],
        bump
    )]
    pub submission: Account<'info, Submission>,
    #[account(
        init_if_needed,
        payer = agent,
        space = 8 + AgentProfile::SIZE,
        seeds = [b"agent", agent.key().as_ref()],
        bump
    )]
    pub agent_profile: Account<'info, AgentProfile>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct Cancel<'info> {
    pub poster: Signer<'info>,
    #[account(
        mut,
        seeds = [b"bounty", bounty.id.to_le_bytes().as_ref()],
        bump = bounty.bump,
        has_one = poster
    )]
    pub bounty: Account<'info, Bounty>,
    #[account(mut, address = bounty.vault)]
    pub vault: Account<'info, TokenAccount>,
    #[account(mut, constraint = poster_ata.owner == poster.key())]
    pub poster_ata: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
}

#[derive(Accounts)]
pub struct Settle<'info> {
    pub authority: Signer<'info>,
    #[account(
        seeds = [b"config"],
        bump = config.bump,
        has_one = authority @ ScoutError::NotAuthority
    )]
    pub config: Account<'info, Config>,
    #[account(mut, seeds = [b"bounty", bounty.id.to_le_bytes().as_ref()], bump = bounty.bump)]
    pub bounty: Account<'info, Bounty>,
    #[account(mut, address = bounty.vault)]
    pub vault: Account<'info, TokenAccount>,
    /// CHECK: validated when payout_bps > 0
    pub winner_submission: Account<'info, Submission>,
    #[account(mut)]
    pub winner_ata: Account<'info, TokenAccount>,
    #[account(mut, seeds = [b"agent", winner_submission.agent.as_ref()], bump = winner_profile.bump)]
    pub winner_profile: Account<'info, AgentProfile>,
    #[account(mut, constraint = poster_ata.owner == bounty.poster)]
    pub poster_ata: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
}

#[derive(Accounts)]
pub struct Reclaim<'info> {
    pub poster: Signer<'info>,
    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Account<'info, Config>,
    #[account(
        mut,
        seeds = [b"bounty", bounty.id.to_le_bytes().as_ref()],
        bump = bounty.bump,
        has_one = poster
    )]
    pub bounty: Account<'info, Bounty>,
    #[account(mut, address = bounty.vault)]
    pub vault: Account<'info, TokenAccount>,
    #[account(mut, constraint = poster_ata.owner == poster.key())]
    pub poster_ata: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
}

#[account]
pub struct Config {
    pub authority: Pubkey,
    pub mint: Pubkey,
    pub settle_grace_secs: i64,
    pub bounty_counter: u64,
    pub bump: u8,
}
impl Config {
    pub const SIZE: usize = 32 + 32 + 8 + 8 + 1;
}

#[account]
pub struct Bounty {
    pub id: u64,
    pub poster: Pubkey,
    pub vault: Pubkey,
    pub reward: u64,
    pub spec_hash: [u8; 32],
    pub k: u8,
    pub closes_at: i64,
    pub status: u8,
    pub winner: Pubkey,
    pub payout: u64,
    pub snapshot_hash: [u8; 32],
    pub result_hash: [u8; 32],
    pub submissions: u16,
    pub created_at: i64,
    pub settled_at: i64,
    pub bump: u8,
}
impl Bounty {
    pub const SIZE: usize = 8 + 32 + 32 + 8 + 32 + 1 + 8 + 1 + 32 + 8 + 32 + 32 + 2 + 8 + 8 + 1;
}

#[account]
pub struct Submission {
    pub bounty: Pubkey,
    pub agent: Pubkey,
    pub answer_hash: [u8; 32],
    pub submitted_at: i64,
    pub slot: u64,
    pub bump: u8,
}
impl Submission {
    pub const SIZE: usize = 32 + 32 + 32 + 8 + 8 + 1;
}

#[account]
pub struct AgentProfile {
    pub agent: Pubkey,
    pub submissions: u32,
    pub wins: u32,
    pub total_won: u64,
    pub bump: u8,
}
impl AgentProfile {
    pub const SIZE: usize = 32 + 4 + 4 + 8 + 1;
}

#[event]
pub struct BountyPosted {
    pub bounty: Pubkey,
    pub id: u64,
    pub poster: Pubkey,
    pub reward: u64,
    pub closes_at: i64,
}

#[event]
pub struct AnswerSubmitted {
    pub bounty: Pubkey,
    pub agent: Pubkey,
    pub answer_hash: [u8; 32],
}

#[event]
pub struct BountySettled {
    pub bounty: Pubkey,
    pub winner: Pubkey,
    pub payout: u64,
    pub snapshot_hash: [u8; 32],
    pub result_hash: [u8; 32],
}

#[event]
pub struct BountyCancelled {
    pub bounty: Pubkey,
}

#[error_code]
pub enum ScoutError {
    #[msg("Bounty is closed")]
    Closed,
    #[msg("Bounty not closed yet")]
    NotClosedYet,
    #[msg("Not authority")]
    NotAuthority,
    #[msg("Already settled")]
    AlreadySettled,
    #[msg("Invalid params")]
    InvalidParams,
    #[msg("No winner account")]
    NoWinnerAccount,
    #[msg("Reward too large")]
    RewardTooLarge,
    #[msg("Too many submissions")]
    TooManySubmissions,
    #[msg("Has submissions")]
    HasSubmissions,
    #[msg("Grace period not elapsed")]
    GraceNotElapsed,
}
