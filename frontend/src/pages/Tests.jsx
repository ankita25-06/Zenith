import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api, { apiError } from "../api";

export default function Tests() {
  const [videos, setVideos] = useState(null);
  const [attempts, setAttempts] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([api.get("/api/videos"), api.get("/api/attempts")])
      .then(([v, a]) => { setVideos(v.data); setAttempts(a.data); })
      .catch((e) => setError(apiError(e)));
  }, []);

  if (error) return <p className="error">{error}</p>;
  if (!videos) return <p className="muted">Loading...</p>;

  const last = {};
  attempts.forEach((a) => { last[a.video_id] = a; });   // attempts arrive oldest first
  const groups = {};
  videos.forEach((v) => { (groups[v.subject || "No subject"] ||= []).push(v); });

  return (
    <>
      <h1>Tests</h1>
      <p className="muted">Pick a lesson to start a timed test.</p>

      {videos.length === 0 && (
        <div className="card">
          <p>No tests yet. Share a YouTube link, file or image in the chat and a test is made for you.</p>
          <div className="actions"><Link className="btn btn-primary" to="/">Go to chat</Link></div>
        </div>
      )}

      {Object.entries(groups).map(([name, list]) => (
        <section className="card" key={name}>
          <h2>{name}</h2>
          {list.map((v) => {
            const l = last[v.id];
            const pct = l ? Math.round((100 * l.score) / l.total) : 0;
            return (
              <div className="row test-row" key={v.id}>
                <div>
                  <div className="row-label">{v.title}</div>
                  {l ? (
                    <>
                      <div className={"bar" + (pct < 60 ? " weak" : "")}><span style={{ width: `${pct}%` }} /></div>
                      <span className="muted small">Last score {l.score}/{l.total} ({pct}%)</span>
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
              {a.title} <span className="muted">· {new Date(a.created_at).toLocaleDateString()} · {a.score}/{a.total}</span>
            </p>
          ))}
        </section>
      )}
    </>
  );
}