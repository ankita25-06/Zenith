import { useState } from "react";
import api, { apiError } from "../api";

const REASONS = [
  ["wrong_answer", "The correct answer is wrong"],
  ["wrong_solution", "The solution has a mistake"],
  ["unclear", "The question is unclear"],
  ["other", "Something else"],
];

export default function ReportQuestion({ qid, reported }) {
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(Boolean(reported));
  const [reason, setReason] = useState("wrong_answer");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function send(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api.post(`/api/questions/${qid}/report`, { reason, note });
      setDone(true);
    } catch (err) {
      setError(apiError(err));
    } finally {
      setBusy(false);
    }
  }

  if (done) return <p className="muted small">Reported. Thanks! This question is now left out of your analytics.</p>;
  if (!open) {
    return <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen(true)}>Report a problem</button>;
  }
  return (
    <form className="report-form" onSubmit={send}>
      <label className="small muted" htmlFor={`rr-${qid}`}>What's wrong?</label>
      <select id={`rr-${qid}`} className="move-select" value={reason} onChange={(e) => setReason(e.target.value)}>
        {REASONS.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
      </select>
      <textarea aria-label="Details (optional)" placeholder="Details (optional)" maxLength={1000}
                value={note} onChange={(e) => setNote(e.target.value)} />
      {error && <p className="error" role="alert">{error}</p>}
      <div className="actions" style={{ marginTop: 0 }}>
        <button className="btn btn-primary btn-sm" disabled={busy}>{busy ? "Sending..." : "Send report"}</button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen(false)}>Cancel</button>
      </div>
    </form>
  );
}