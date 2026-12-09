import { loadBundle } from "../../../lib/bundles";
import { notFound } from "next/navigation";

export default async function ArenaPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const bundle = loadBundle(id);
  if (!bundle) notFound();

  const byAgent = new Map<string, any[]>();
  for (const v of bundle.verdicts ?? []) {
    const list = byAgent.get(v.agent) ?? [];
    list.push(v);
    byAgent.set(v.agent, list);
  }

  return (
    <div>
      <h1>Arena · bounty #{bundle.program.bountyId}</h1>
      <p className="section-lead">{bundle.spec.title}</p>
      <p className="meta" style={{ marginBottom: "0.75rem" }}>
        Winner {bundle.result.winner ? `${bundle.result.winner.slice(0, 18)}…` : "none"} · payout{" "}
        {bundle.result.payoutBps / 100}% · settle{" "}
        {bundle.program.settleTx?.slice(0, 18) ?? "—"}…
      </p>
      <p className="section-lead">
        Re-check offline: <code>pnpm verify {bundle.program.bountyId}</code>
      </p>

      <h2>Scouts</h2>
      <p className="section-lead">
        Each scout holds its own wallet story. Spend meters mark replayed data calls (0.005 USDC
        each when live over x402).
      </p>
      <div className="grid scouts">
        {bundle.submissions.map((s) => {
          const spend =
            (s.answer.evidence ?? []).filter((e: any) => e.payment).length * 0.005;
          const max = 0.2;
          return (
            <div key={s.agent} className="scout-panel">
              <strong>{s.answer.strategy}</strong>
              <div className="meta">{s.agent.slice(0, 14)}…</div>
              <div style={{ margin: "0.65rem 0 0.35rem" }}>
                <span className="meta">Data spend (REPLAY)</span>
                <div className="meter" aria-hidden>
                  <span style={{ width: `${Math.min(100, (spend / max) * 100)}%` }} />
                </div>
                <span className="meta">
                  {spend.toFixed(3)} USDC · {(s.answer.evidence ?? []).length} calls
                </span>
              </div>
              <div>Candidates: {s.answer.candidates.length}</div>
              <div className="meta">hash {s.answerHash.slice(0, 16)}…</div>
            </div>
          );
        })}
      </div>

      <h2>Verification theater</h2>
      <p className="section-lead">
        Eligible if passes ≥ k and fails ≤ maxFails. Among eligible: fewer fails, then earlier
        slot. One shared CoinGecko snapshot for every scout. Verdicts are ours, not CoinGecko&apos;s.
      </p>

      {[...byAgent.entries()].map(([agent, verdicts]) => (
        <div key={agent} style={{ marginBottom: "1.75rem" }}>
          <h3 className="meta" style={{ fontSize: "0.85rem", letterSpacing: 0 }}>
            {agent.slice(0, 18)}…
          </h3>
          <table className="theater">
            <thead>
              <tr>
                <th>candidate</th>
                {bundle.spec.predicates.map((p) => (
                  <th key={p.f}>
                    {p.f} {p.op} {String(p.v)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {verdicts.map((v, i) => (
                <tr key={i}>
                  <td>
                    <code>{v.candidate.token}</code>
                    <div className="meta">{v.candidate.note}</div>
                  </td>
                  {v.cells.map((c: any) => (
                    <td
                      key={c.f}
                      className={`cell ${c.ok === true ? "ok" : c.ok === false ? "fail" : "unk"}`}
                      title={`${c.source.endpoint} · ${c.source.jsonPath}`}
                    >
                      {c.ok === true ? "pass" : c.ok === false ? "fail" : "n/a"}{" "}
                      <span>({String(c.actual)})</span>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  );
}
