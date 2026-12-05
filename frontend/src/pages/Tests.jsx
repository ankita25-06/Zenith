import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import api, { apiError } from "../api";
import CreateTest from "../components/CreateTest";

export default function Tests() {
  const [videos, setVideos] = useState(null);
  const [attempts, setAttempts] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      const [v, a, j] = await Promise.all([
        api.get("/api/videos"), api.get("/api/attempts"), api.get("/api/tests/jobs"),
      ]);
      setVideos(v.data); setAttempts(a.data); setJobs(j.data);
    } catch (e) {
      setError(apiError(e));
    }
  }, []);

  useEffect(() => { loadAll(); }, [loadAll]);

  const hasActive = jobs.some((j) => j.status === "queued" || j.status === "running");

  useEffect(() => {
    if (!hasActive) return;
    const t = setInterval(async () => {
      try { setJobs((await api.get("/api/tests/jobs")).data); } catch { /* keep polling */ }
    }, 3000);
    return () => clearInterval(t);
  }, [hasActive]);

  const wasActive = useRef(false);
  useEffect(() => {
    if (wasActive.current && !hasActive) loadAll();     // a job just finished
    wasActive.current = hasActive;
  }, [hasActive, loadAll]);

  if (error && !videos) return <p className="error">{error}</p>;
  if (!videos) return <p className="muted">Loading...</p>;

  const last = {};
  attempts.forEach((a) => { last[a.video_id] = a; });     // attempts arrive oldest first
  const pctOf = (a) => (a.max_marks ? Math.round((100 * Math.max(a.marks, 0)) / a.max_marks)
                                    : Math.round((100 * a.score) / a.total));
  const scoreText = (a) => (a.max_marks ? `${a.marks}/${a.max_marks} marks` : `${a.score}/${a.total}`);

  const groups = {};
  videos.forEach((v) => { (groups[v.subject || "No subject"] ||= []).push(v); });

  return (
    <>
      <h1>Tests</h1>
      <p className="muted">Practise with a timer, then review every solution when the test ends.</p>

      <div className="actions" style={{ marginTop: 12 }}>
        <button className="btn btn-primary" onClick={() => setCreating(!creating)} aria-expanded={creating}>
          {creating ? "Close" : "+ Create a test"}
        </button>
      </div>

      {creating && (
        <CreateTest onStarted={async () => { setCreating(false); await loadAll(); }} />
      )}

      {jobs.slice(0, 3).map((j) => (
        <div className="card job" key={j.id}>
          <div className="row-label"><strong>{j.title}</strong></div>
          {(j.status === "queued" || j.status === "running") && (
            <>
              <div className="bar"><span style={{ width: `${j.total ? Math.round((100 * j.done) / j.total) : 0}%` }} /></div>
              <p className="muted small" role="status">
                Writing questions: {j.done} of {j.total}. You can leave this page, it keeps going.
              </p>
            </>
          )}
          {j.status === "done" && (
            <div className="actions" style={{ marginTop: 8 }}>
              <span className="muted">Ready.</span>
              <Link className="btn btn-primary btn-sm" to={`/videos/${j.video_id}/test`}>Start</Link>
            </div>
          )}
          {j.status === "failed" && <p className="error" role="alert">{j.error || "That didn't work. Please try again."}</p>}
          {j.note && <p className="muted small">{j.note}</p>}
        </div>
      ))}

      {videos.length === 0 && jobs.length === 0 && (
        <div className="card">
          <p>No tests yet. Create a test above, or share a YouTube link, file or image in the chat.</p>
        </div>
      )}

      {Object.entries(groups).map(([name, list]) => (
        <section className="card" key={name}>
          <h2>{name}</h2>
          {list.map((v) => {
            const l = last[v.id];
            const pct = l ? pctOf(l) : 0;
            const cfg = v.config || {};
            return (
              <div className="row test-row" key={v.id}>
                <div>
                  <div className="row-label">{v.title}</div>
                  <div className="chips" style={{ margin: "4px 0" }}>
                    {cfg.label && <span className="chip alt">{cfg.label}</span>}
                    {v.question_count > 0 && <span className="chip alt">{v.question_count} questions</span>}
                    {cfg.duration_min && <span className="chip alt">{cfg.duration_min} min</span>}
                  </div>
                  {l ? (
                    <>
                      <div className={"bar" + (pct < 60 ? " weak" : "")}><span style={{ width: `${pct}%` }} /></div>
                      <span className="muted small">Last score {scoreText(l)} ({pct}%)</span>
                    </>
                  ) : (
                    <span className="muted small">Not taken yet</span>
                  )}
                </div>
                <Link className="btn btn-primary btn-sm" to={`/videos/${v.id}/test`}>{l ? "Retake" : "Start"}</Link>
              </div>
            );
          })}
        </section>
      ))}

      {attempts.length > 0 && (
        <section className="card">
          <h2>Recent attempts</h2>
          {[...attempts].reverse().slice(0, 5).map((a) => (
            <p key={a.id} style={{ margin: "8px 0" }}>
              {a.title} <span className="muted">· {new Date(a.created_at).toLocaleDateString()} · {scoreText(a)}</span>
            </p>
          ))}
        </section>
      )}
    </>
  );
}