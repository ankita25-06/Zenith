import { useCallback, useEffect, useState } from "react";
import api, { apiError } from "../api";

const REASON = {
  wrong_answer: "Correct answer is wrong", wrong_solution: "Solution has a mistake",
  unclear: "Unclear question", other: "Other",
};
const LETTERS = "ABCDEF";

function ReportCard({ r, onDone }) {
  const [correct, setCorrect] = useState(r.qtype === "mcq" ? String(r.answer_index) : String(r.numeric_answer ?? ""));
  const [solution, setSolution] = useState(r.solution);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function act(fn) {
    setBusy(true);
    setError("");
    try { await fn(); await onDone(); } catch (e) { setError(apiError(e)); setBusy(false); }
  }

  const save = () => act(async () => {
    const body = { solution };
    if (r.qtype === "mcq") body.answer_index = Number(correct);
    else if (correct.trim() !== "") body.numeric_answer = Number(correct);
    await api.patch(`/api/admin/questions/${r.question_id}`, body);
    await api.post(`/api/admin/reports/${r.id}/resolve`, { status: "resolved" });
  });
  const dismiss = () => act(() => api.post(`/api/admin/reports/${r.id}/resolve`, { status: "dismissed" }));

  return (
    <section className="card">
      <div className="chips" style={{ margin: 0 }}>
        <span className="chip weak">{REASON[r.reason]}</span>
        <span className="chip alt">{r.test}</span>
        {r.subject && <span className="chip alt">{r.subject}</span>}
        <span className="chip">{r.topic}</span>
      </div>
      <h3>{r.question}</h3>
      {r.qtype === "mcq" && r.options.map((o, i) => (
        <div key={i} className={"ropt" + (i === r.answer_index ? " right" : "")}>
          {LETTERS[i]}. {o}{i === r.answer_index && <strong> · Current answer</strong>}
        </div>
      ))}
      {r.qtype === "numeric" && <p>Current answer: <strong>{r.numeric_answer}</strong></p>}
      {r.note && <p className="muted">Student's note: {r.note}</p>}

      <div className="field">
        <label htmlFor={`c-${r.id}`}>Correct answer</label>
        {r.qtype === "mcq" ? (
          <select id={`c-${r.id}`} value={correct} onChange={(e) => setCorrect(e.target.value)}>
            {r.options.map((o, i) => <option key={i} value={i}>{LETTERS[i]}. {o}</option>)}
          </select>
        ) : (
          <input id={`c-${r.id}`} type="number" step="1" value={correct} onChange={(e) => setCorrect(e.target.value)} />
        )}
      </div>
      <div className="field">
        <label htmlFor={`s-${r.id}`}>Solution</label>
        <textarea id={`s-${r.id}`} value={solution} onChange={(e) => setSolution(e.target.value)} />
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="actions" style={{ marginTop: 0 }}>
        <button className="btn btn-primary btn-sm" onClick={save} disabled={busy}>Save fix and resolve</button>
        <button className="btn btn-ghost btn-sm" onClick={dismiss} disabled={busy}>Dismiss</button>
      </div>
    </section>
  );
}

export default function Admin() {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");
  const load = useCallback(
    () => api.get("/api/admin/reports").then((r) => setRows(r.data)).catch((e) => setError(apiError(e))),
    []
  );
  useEffect(() => { load(); }, [load]);

  if (error) return <p className="error">{error}</p>;
  if (!rows) return <p className="muted">Loading...</p>;
  return (
    <>
      <h1>Reported questions</h1>
      <p className="muted">{rows.length} open. Fixing a question changes the student's copy of that test from now on. Past marks stay as they were.</p>
      {rows.length === 0 && <div className="card"><p>Nothing to review.</p></div>}
      {rows.map((r) => <ReportCard key={r.id} r={r} onDone={load} />)}
    </>
  );
}