import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api, { apiError } from "../api";

export default function Analytics() {
  const [stats, setStats] = useState(null);
  const [attempts, setAttempts] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([api.get("/api/analytics/topics"), api.get("/api/attempts")])
      .then(([s, a]) => { setStats(s.data); setAttempts(a.data); })
      .catch((e) => setError(apiError(e)));
  }, []);

  if (error) return <p className="error">{error}</p>;
  if (!stats) return <p className="muted">Loading...</p>;

  if (attempts.length === 0) {
    return (
      <>
        <h1>Analytics</h1>
        <div className="card">
          <p>Take a test to see your marks and weak topics here.</p>
          <div className="actions"><Link className="btn btn-primary" to="/">Add a lesson</Link></div>
        </div>
      </>
    );
  }

  const topics = Object.entries(stats.topics).sort((a, b) => a[1].accuracy - b[1].accuracy);

  return (
    <>
      <h1>Analytics</h1>
      <p className="muted">{attempts.length} test{attempts.length === 1 ? "" : "s"} taken</p>

      <section className="card">
        <h2>Weak topics</h2>
        {stats.weak.length === 0 ? (
          <p className="muted">
            Nothing flagged yet. A topic needs at least 3 answered questions and under 60% accuracy to show up here.
          </p>
        ) : (
          <div className="chips">
            {stats.weak.map((w) => (
              <span className="chip weak" key={w.topic}>{w.topic} · {Math.round(w.accuracy * 100)}%</span>
            ))}
          </div>
        )}
      </section>

      <section className="card">
        <h2>Accuracy by topic</h2>
        {topics.map(([topic, s]) => {
          const pct = Math.round(s.accuracy * 100);
          return (
            <div className="row" key={topic}>
              <div>
                <div className="row-label">{topic}</div>
                <div className={"bar" + (pct < 60 ? " weak" : "")}><span style={{ width: `${pct}%` }} /></div>
              </div>
              <span className="muted">{pct}%</span>
            </div>
          );
        })}
      </section>

      <section className="card">
        <h2>Test history</h2>
        {[...attempts].reverse().map((a) => {
          const pct = a.max_marks ? Math.round((100 * Math.max(a.marks, 0)) / a.max_marks) : Math.round((100 * a.score) / a.total);
          return (
            <div className="row" key={a.id}>
              <div>
                <div className="row-label">
                  <Link to={`/videos/${a.video_id}`} className="back" style={{ margin: 0 }}>Lesson {a.tittle}</Link>
                  <span className="muted"> · {new Date(a.created_at).toLocaleDateString()}</span>
                </div>
                <div className={"bar" + (pct < 60 ? " weak" : "")}><span style={{ width: `${pct}%` }} /></div>
              </div>
              <span className="muted">{a.score}/{a.total}</span>
            </div>
          );
        })}
      </section>
    </>
  );
}