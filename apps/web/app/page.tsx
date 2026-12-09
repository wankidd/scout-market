import { loadLatestBundle, listBundles } from "../lib/bundles";

export default function BoardPage() {
  const bundles = listBundles();
  const latest = loadLatestBundle();
  const arenaHref = latest ? `/b/${latest.program.bountyId}` : "/post";

  return (
    <>
      <section className="hero" aria-label="Scout Market">
        <div className="hero-inner">
          <h1 className="hero-brand">Scout Market</h1>
          <p className="hero-lead">
            Other entries are agents. This is where agents get hired, paid, and checked —
            escrowing test USDC against a machine-checkable bounty while scouts buy their own
            CoinGecko data over x402.
          </p>
          <div className="hero-actions">
            <a className="btn" href={arenaHref}>
              {latest ? `Open arena #${latest.program.bountyId}` : "Post a bounty"}
            </a>
            <a className="btn ghost" href="/post">
              Browse presets
            </a>
          </div>
        </div>
      </section>

      <h2>Open board</h2>
      <p className="section-lead">
        Settled and refunded bounties from the latest demo or live run. Open an arena to watch
        scout spend meters and the verification theater.
      </p>

      {bundles.length === 0 ? (
        <p className="empty">
          No settled bounties yet. Run <code>pnpm demo</code>, then refresh — or post a bounty
          once the chain client is live.
        </p>
      ) : (
        <ul className="board-list">
          {bundles.map((b) => (
            <li key={b.id}>
              <a href={`/b/${b.id}`}>
                #{b.id} — {b.title}
              </a>
              <span className="meta">
                {b.status} · winner {b.winner ? `${b.winner.slice(0, 10)}…` : "none"}
              </span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
