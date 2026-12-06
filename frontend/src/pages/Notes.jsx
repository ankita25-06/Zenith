import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import api, { apiError } from "../api";
import Markdown from "../components/Markdown";

export default function Notes() {
  const { id } = useParams();
  const [v, setV] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    setV(null);
    setError("");
    api.get(`/api/videos/${id}`).then((r) => setV(r.data)).catch((e) => setError(apiError(e)));
  }, [id]);

  if (error) return <p className="error">{error}</p>;
  if (!v) return <p className="muted">Loading...</p>;

  const backTo = v.subject_id ? `/subjects/${v.subject_id}` : "/library";

  return (
    <>
      <Link to={backTo} className="back">← {v.subject_id ? "Back to subject" : "All notes"}</Link>
      <h1>{v.title}</h1>
      <div className="chips">
        {v.topics.map((t) => <span className="chip" key={t}>{t}</span>)}
      </div>

      <section className="card">
        <h2>Summary</h2>
        <Markdown>{v.summary}</Markdown>
      </section>

      <section className="card">
        <h2>Key points</h2>
        <ul>{v.key_points.map((p, i) => <li key={i}><Markdown>{p}</Markdown></li>)}</ul>
      </section>

      <div className="actions">
        <Link className="btn btn-primary" to={`/videos/${id}/test`}>Take the test</Link>
        {v.url && (
          <a className="btn btn-ghost" href={v.url} target="_blank" rel="noreferrer">
            {v.source_type === "youtube" ? "Watch video" : "Open source"}
          </a>
        )}
      </div>
    </>
  );
}