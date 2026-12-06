import { Link } from "react-router-dom";


export const SOURCE = { youtube: "YouTube", link: "Web link", file: "File", image: "Image", test: "Test", exam: "Exam mock" };

export default function LessonCard({ v, children }) {
  return (
    <div className="card lesson-card">
      <h3><Link to={`/videos/${v.id}`}>{v.title}</Link></h3>
      <div className="chips">
        <span className="chip alt">{SOURCE[v.source_type] || "Notes"}</span>
        {v.subject && <span className="chip alt">{v.subject}</span>}
        {v.topics.slice(0, 4).map((t) => <span className="chip" key={t}>{t}</span>)}
      </div>
      <p className="muted small">{new Date(v.created_at).toLocaleDateString()}</p>
      <div className="actions" style={{ marginTop: 8 }}>
        <Link className="btn btn-ghost btn-sm" to={`/videos/${v.id}`}>Notes</Link>
        <Link className="btn btn-primary btn-sm" to={`/videos/${v.id}/test`}>Take test</Link>
        {children}
      </div>
    </div>
  );
}