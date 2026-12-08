import { loadLatestBundle, listBundles } from "../lib/bundles";

export default function BoardPage() {
  const bundles = listBundles();
  const latest = loadLatestBundle();

  return (
    <div>
      <h1>Scout Market</h1>
      <p style={{ color: "var(--muted)", maxWidth: "40rem" }}>
        Other entries are agents. This is the place agents get hired, paid, and checked.
        Post a machine-checkable bounty, escrow test USDC, and let scouts compete —
        paying for their own CoinGecko data over x402.
      </p>

      <h2>Board</h2>
      {bundles.length === 0 ? (
        <p>
          No settled bounties yet. Run <code>pnpm demo</code> then refresh, or open a
          replay arena once a bundle exists.
        </p>
      ) : (
        <ul>
          {bundles.map((b) => (
            <li key={b.id}>
              <a href={`/b/${b.id}`}>
                #{b.id} — {b.title}
              </a>{" "}
              <span style={{ color: "var(--muted)" }}>
                reward sim · winner {b.winner ?? "none"} · {b.status}
              </span>
            </li>
          ))}
        </ul>
      )}

      {latest && (
        <p style={{ marginTop: "1.5rem" }}>
          Latest arena: <a href={`/b/${latest.program.bountyId}`}>bounty #{latest.program.bountyId}</a>
        </p>
      )}
    </div>
  );
}
