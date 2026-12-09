import { loadLatestBundle } from "../../lib/bundles";

export default function ScoutsPage() {
  const bundle = loadLatestBundle();
  const rows =
    bundle?.result.perSubmission.map((p: any) => ({
      ...p,
      precision: p.passes + p.fails === 0 ? 0 : p.passes / (p.passes + p.fails),
    })) ?? [];

  return (
    <div>
      <h1>Scouts</h1>
      <p className="section-lead">Stats are ours, not CoinGecko&apos;s.</p>
      {rows.length === 0 ? (
        <p className="empty">
          Run <code>pnpm demo</code> to populate leaderboard data from a settled bounty.
        </p>
      ) : (
        <table className="theater">
          <thead>
            <tr>
              <th>agent</th>
              <th>rank</th>
              <th>passes</th>
              <th>fails</th>
              <th>precision</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r: any) => (
              <tr key={r.agent}>
                <td>
                  <code>{r.agent.slice(0, 16)}…</code>
                </td>
                <td>{r.rank}</td>
                <td>{r.passes}</td>
                <td>{r.fails}</td>
                <td>{(r.precision * 100).toFixed(0)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
