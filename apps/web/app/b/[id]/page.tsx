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
      <p style={{ color: "var(--muted)" }}>{bundle.spec.title}</p>
      <p>
        Winner: <code>{bundle.result.winner ?? "none"}</code> · payout{" "}
        {bundle.result.payoutBps / 100}% · settle{" "}
        <code>{bundle.program.settleTx?.slice(0, 18) ?? "—"}…</code>
      </p>
      <p>
        Re-check offline: <code>pnpm verify {bundle.program.bountyId}</code>
      </p>

      <h2>Scouts</h2>
      <div className="grid scouts">
        {bundle.submissions.map((s) => {
          const spend =
            (s.answer.evidence ?? []).filter((e: any) => e.payment).length * 0.005;
          const max = 0.2;
          return (
            <div key={s.agent} style={{ borderTop: "1px solid var(--line)", paddingTop: "0.75rem" }}>
              <strong>{s.answer.strategy}</strong>
              <div style={{ fontFamily: "var(--font-mono)", fontSize: "0.75rem", color: "var(--muted)" }}>
                {s.agent.slice(0, 12)}…
              </div>
              <div style={{ margin: "0.5rem 0" }}>
                Data spend (REPLAY)
                <div className="meter">
                  <span style={{ width: `${Math.min(100, (spend / max) * 100)}%` }} />
                </div>
                <small>{spend.toFixed(3)} USDC · {(s.answer.evidence ?? []).length} calls</small>
              </div>
              <div>Candidates: {s.answer.candidates.length}</div>
              <div style={{ fontFamily: "var(--font-mono)", fontSize: "0.7rem" }}>
                hash {s.answerHash.slice(0, 16)}…
              </div>
            </div>
          );
        })}
      </div>

      <h2 style={{ marginTop: "2rem" }}>Verification theater</h2>
      <p style={{ color: "var(--muted)" }}>
        Eligible if passes ≥ k and fails ≤ maxFails. Among eligible: fewer fails, then earlier
        slot. One shared CoinGecko snapshot for every scout.
      </p>

      {[...byAgent.entries()].map(([agent, verdicts]) => (
        <div key={agent} style={{ marginBottom: "1.5rem" }}>
          <h3 style={{ fontFamily: "var(--font-mono)", fontSize: "0.9rem" }}>
            {agent.slice(0, 16)}…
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
                    <div style={{ color: "var(--muted)", fontSize: "0.75rem" }}>
                      {v.candidate.note}
                    </div>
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
