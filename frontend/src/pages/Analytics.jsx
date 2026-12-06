import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api, { apiError } from "../api";

function Meter({ label, pct, note }) {
  return (
    <div className="row">
      <div>
        <div className="row-label">{label}</div>
        <div className={"bar" + (pct != null && pct < 60 ? " weak" : "")}>
          <span style={{ width: `${pct ?? 0}%` }} />
        </div>
        {note && <span className="muted small">{note}</span>}
      </div>
      <span className="muted">{pct == null ? "–" : `${pct}%`}</span>
    </div>
  );
}

const noteOf = (x) => (x.answered ? `${x.tests_taken} test${x.tests_taken === 1 ? "" : "s"} · ${x.answered} questions answered` : "No tests taken yet");

export default function Analytics() {
  const [data, setData] = useState(null);
  const [attempts, setAttempts] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([api.get("/api/analytics/overview"), api.get("/api/attempts")])
      .then(([o, a]) => { setData(o.data); setAttempts(a.data); })
      .catch((e) => setError(apiError(e)));
  }, []);

  if (error) return <p className="error">{error}</p>;
  if (!data) return <p className="muted">Loading...</p>;

  if (attempts.length === 0) {
    return (
      <>
        <h1>Analytics</h1>
        <div className="card">
          <p>Take a test to see your marks, subjects and chapters here.</p>
          <div className="actions"><Link className="btn btn-primary" to="/tests">Go to tests</Link></div>
        </div>
      </>
    );
  }

  const o = data.overall;
  const pctOf = (a) => (a.max_marks ? Math.round((100 * Math.max(a.marks, 0)) / a.max_marks)
                                    : Math.round((100 * a.score) / a.total));
  const scoreText = (a) => (a.max_marks ? `${a.marks}/${a.max_marks}` : `${a.score}/${a.total}`);

  return (
    <>
      <h1>Analytics</h1>

      <div className="stats">
        <div className="card stat"><b>{o.tests_taken}</b>Tests taken</div>
        <div className="card stat"><b>{o.average_percent == null ? "–" : `${o.average_percent}%`}</b>Average score</div>
        <div className="card stat"><b>{o.accuracy == null ? "–" : `${o.accuracy}%`}</b>Accuracy</div>
        <div className="card stat"><b>{o.answered}</b>Questions answered</div>
      </div>

      {data.focus.length > 0 && (
        <section className="card">
          <h2>Focus next</h2>
          <p className="muted">Your weakest chapters so far:</p>
          <div className="chips">
            {data.focus.map((f) => (
              <Link key={`${f.subject_id}-${f.chapter_id}`} className="chip weak" to={`/subjects/${f.subject_id}`}>
                {f.subject}{f.chapter ? ` › ${f.chapter}` : ""} · {f.accuracy}%
              </Link>
            ))}
          </div>
        </section>
      )}

      <h2 className="section-title">Subjects and chapters</h2>
      {data.subjects.length === 0 && (
        <p className="muted">Add subjects and chapters to see your results broken down here.</p>
      )}
      {data.subjects.map((s, i) => (
        <details className="card" key={s.id} open={i === 0}>
          <summary>
            <strong>{s.name}</strong>
            <span className="muted"> · {s.accuracy == null ? "no tests yet" : `${s.accuracy}% accuracy`}</span>
          </summary>
          <p className="muted small">{noteOf(s)}</p>
          {s.chapters.map((c) => (
            <Meter key={c.id} label={c.name} pct={c.accuracy} note={noteOf(c)} />
          ))}
          {s.chapters.length > 0 && s.unsorted.answered > 0 && (
            <Meter label="Not in a chapter" pct={s.unsorted.accuracy} note={noteOf(s.unsorted)} />
          )}
          {s.weak.length > 0 && (
            <>
              <p className="muted small" style={{ marginBottom: 4 }}>Weak topics</p>
              <div className="chips">
                {s.weak.map((w) => <span className="chip weak" key={w.topic}>{w.topic} · {Math.round(w.accuracy * 100)}%</span>)}
              </div>
            </>
          )}
          <div className="actions"><Link className="btn btn-ghost btn-sm" to={`/subjects/${s.id}`}>Open subject</Link></div>
        </details>
      ))}

      {data.unassigned.answered > 0 && (
        <section className="card">
          <Meter label="Tests not in any subject" pct={data.unassigned.accuracy} note={noteOf(data.unassigned)} />
        </section>
      )}

      <section className="card">
        <h2>Test history</h2>
        {[...attempts].reverse().map((a) => {
          const pct = pctOf(a);
          return (
            <div className="row" key={a.id}>
              <div>
                <div className="row-label">
                  <Link to={`/videos/${a.video_id}`} className="back" style={{ margin: 0 }}>{a.title}</Link>
                  <span className="muted"> · {new Date(a.created_at).toLocaleDateString()}</span>
                </div>
                <div className={"bar" + (pct < 60 ? " weak" : "")}><span style={{ width: `${pct}%` }} /></div>
              </div>
              <span className="muted">{scoreText(a)}</span>
            </div>
          );
        })}
      </section>
    </>
  );
}