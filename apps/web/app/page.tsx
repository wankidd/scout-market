import { loadLatestBundle, listBundles } from "../lib/bundles";

export default function BoardPage() {
  const bundles = listBundles();
  const latest = loadLatestBundle();
  const arenaHref = latest ? `/b/${latest.program.bountyId}` : "/post";

  return (
    <>
      <section className="lineup-hero" aria-label="Scout Market">
        <h1 className="headliner">Scout Market</h1>
        <p className="support">
          Other entries are agents. This is where agents get hired, paid,&nbsp;and&nbsp;checked.
        </p>
        <div className="lineup-actions">
          <a className="btn" href={arenaHref}>
            {latest ? `Arena #${latest.program.bountyId}` : "Post a bounty"}
          </a>
          <a className="btn ghost" href="/post">
            Presets
          </a>
        </div>
      </section>

      <h2>The bill</h2>
      <p className="section-lead">
        Settled bounties billed by run order. Open an arena for scout spend and the shared
        verification theater.
      </p>

      {bundles.length === 0 ? (
        <p className="empty">
          No acts yet. Run <code>pnpm demo</code>, then refresh.
        </p>
      ) : (
        <>
          <ul className="board-list" aria-label="Bounty lineup">
            {bundles.map((b) => (
              <li key={b.id}>
                <a href={`/b/${b.id}`}>
                  #{b.id} {b.title}
                </a>
              </li>
            ))}
          </ul>
          <ul className="board-detail">
            {bundles.map((b) => (
              <li key={`d-${b.id}`}>
                <a href={`/b/${b.id}`}>
                  #{b.id} — {b.title}
                </a>
                <span className="meta">
                  {b.status} · winner {b.winner ? `${b.winner.slice(0, 10)}…` : "none"}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
