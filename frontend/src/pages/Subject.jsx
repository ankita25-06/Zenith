import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import api, { apiError } from "../api";
import { useSubjects } from "../SubjectsContext";
import LessonCard from "../components/LessonCard";

export default function Subject() {
  const { id } = useParams();
  const nav = useNavigate();
  const { refresh } = useSubjects();
  const [s, setS] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    setS(null);
    setError("");
    api.get(`/api/subjects/${id}`).then((r) => setS(r.data)).catch((e) => setError(apiError(e)));
  }, [id]);

  async function remove() {
    if (!window.confirm(`Delete "${s.name}"? Its notes stay under All notes.`)) return;
    try {
      await api.delete(`/api/subjects/${id}`);
      await refresh();
      nav("/library");
    } catch (e) {
      setError(apiError(e));
    }
  }

  if (error) return <p className="error">{error}</p>;
  if (!s) return <p className="muted">Loading...</p>;

  return (
    <>
      <h1>{s.name}</h1>

      <div className="stats">
        <div className="card stat"><b>{s.lessons.length}</b>Notes</div>
        <div className="card stat"><b>{s.tests_taken}</b>Tests taken</div>
        <div className="card stat"><b>{s.average_percent == null ? "–" : `${s.average_percent}%`}</b>Average score</div>
      </div>

      {s.weak.length > 0 && (
        <section className="card">
          <h2>Weak topics in {s.name}</h2>
          <div className="chips">
            {s.weak.map((w) => (
              <span className="chip weak" key={w.topic}>{w.topic} · {Math.round(w.accuracy * 100)}%</span>
            ))}
          </div>
        </section>
      )}

      <div className="actions">
        <Link className="btn btn-primary" to={`/?subject=${s.id}`}>Add material in chat</Link>
        <button className="btn btn-ghost" onClick={remove}>Delete subject</button>
      </div>

      <h2 className="section-title">Notes</h2>
      {s.lessons.length === 0 && (
        <p className="muted">Nothing here yet. Use "Add material in chat" to share a YouTube link, file or image.</p>
      )}
      <div className="video-list">
        {s.lessons.map((v) => <LessonCard key={v.id} v={v} />)}
      </div>
    </>
  );
}