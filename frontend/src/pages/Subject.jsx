import { useCallback, useEffect, useState } from "react";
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
  const [tab, setTab] = useState("all");            // "all" | "none" | a chapter id
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(
    () => api.get(`/api/subjects/${id}`).then((r) => setS(r.data)).catch((e) => setError(apiError(e))),
    [id]
  );

  useEffect(() => {
    setS(null); setError(""); setTab("all"); setAdding(false); setEditing(false);
    load();
  }, [load]);

  async function run(fn) {
    setBusy(true);
    setError("");
    try { await fn(); } catch (e) { setError(apiError(e)); } finally { setBusy(false); }
  }

  const addChapter = (e) => { e.preventDefault(); run(async () => {
    const r = await api.post(`/api/subjects/${id}/chapters`, { name: newName });
    setNewName(""); setAdding(false);
    await load(); setTab(String(r.data.id));
  }); };

  const renameChapter = (e) => { e.preventDefault(); run(async () => {
    await api.patch(`/api/chapters/${tab}`, { name: editName });
    setEditing(false); await load();
  }); };

  const deleteChapter = () => run(async () => {
    if (!window.confirm("Delete this chapter? Its notes stay in the subject.")) return;
    await api.delete(`/api/chapters/${tab}`);
    setTab("all"); await load();
  });

  const move = (lessonId, chapterId) => run(async () => {
    await api.patch(`/api/videos/${lessonId}/location`, {
      subject_id: Number(id), chapter_id: chapterId ? Number(chapterId) : null,
    });
    await load();
  });

  const removeSubject = () => run(async () => {
    if (!window.confirm(`Delete "${s.name}"? Its notes stay under All notes.`)) return;
    await api.delete(`/api/subjects/${id}`);
    await refresh();
    nav("/library");
  });

  const practice = () => run(async () => {
    const form = new FormData();
    form.append("kind", "weak");
    form.append("subject_id", id);
    if (current) form.append("chapter_id", String(current.id));
    form.append("count", "15");
    await api.post("/api/tests/generate", form);
    nav("/tests");
  });

  if (error && !s) return <p className="error">{error}</p>;
  if (!s) return <p className="muted">Loading...</p>;

  const current = s.chapters.find((c) => String(c.id) === tab);
  const unsortedCount = s.lessons.filter((v) => !v.chapter_id).length;
  const lessons = s.lessons.filter((v) =>
    tab === "all" ? true : tab === "none" ? !v.chapter_id : String(v.chapter_id) === tab);
  const info = current || s;

  return (
    <>
      <h1>{s.name}</h1>

      <div className="stats">
        <div className="card stat"><b>{info.notes}</b>Notes</div>
        <div className="card stat"><b>{info.tests_taken}</b>Tests taken</div>
        <div className="card stat"><b>{info.average_percent == null ? "–" : `${info.average_percent}%`}</b>Average score</div>
        <div className="card stat"><b>{info.accuracy == null ? "–" : `${info.accuracy}%`}</b>Accuracy</div>
      </div>

      {info.weak.length > 0 && (
        <section className="card">
          <h2>Weak topics{current ? ` in ${current.name}` : ""}</h2>
          <div className="chips">
            {info.weak.map((w) => (
              <span className="chip weak" key={w.topic}>{w.topic} · {Math.round(w.accuracy * 100)}%</span>
            ))}
          </div>
        </section>
      )}

      <h2 className="section-title">Chapters</h2>
      <div className="tabs" role="group" aria-label="Chapters">
        <button type="button" className={"tab" + (tab === "all" ? " on" : "")} aria-pressed={tab === "all"}
                onClick={() => setTab("all")}>All ({s.lessons.length})</button>
        {s.chapters.map((c) => (
          <button type="button" key={c.id} className={"tab" + (tab === String(c.id) ? " on" : "")}
                  aria-pressed={tab === String(c.id)}
                  onClick={() => { setTab(String(c.id)); setEditing(false); }}>
            {c.name} ({c.notes + c.tests})
          </button>
        ))}
        {unsortedCount > 0 && s.chapters.length > 0 && (
          <button type="button" className={"tab" + (tab === "none" ? " on" : "")} aria-pressed={tab === "none"}
                  onClick={() => setTab("none")}>Not in a chapter ({unsortedCount})</button>
        )}
        <button type="button" className="tab" onClick={() => setAdding(!adding)}>+ Add chapter</button>
      </div>

      {adding && (
        <form className="add-form" onSubmit={addChapter} style={{ marginBottom: 12 }}>
          <input aria-label="Chapter name" placeholder="e.g. Kinematics" value={newName} maxLength={80}
                 onChange={(e) => setNewName(e.target.value)} required autoFocus />
          <button className="btn btn-primary btn-sm" disabled={busy}>Add</button>
        </form>
      )}

      {error && <p className="error" role="alert">{error}</p>}

      <div className="actions" style={{ marginTop: 0 }}>
        <Link className="btn btn-primary btn-sm" to={`/?subject=${s.id}${current ? `&chapter=${current.id}` : ""}`}>
          Add material in chat
        </Link>
                <button className="btn btn-primary btn-sm" onClick={practice} disabled={busy}>
          Practice weak topics{current ? ` in ${current.name}` : ""}
        </button>
        {current && !editing && (
          <>
            <button className="btn btn-ghost btn-sm" onClick={() => { setEditName(current.name); setEditing(true); }}>Rename chapter</button>
            <button className="btn btn-ghost btn-sm" onClick={deleteChapter} disabled={busy}>Delete chapter</button>
          </>
        )}
        {!current && <button className="btn btn-ghost btn-sm" onClick={removeSubject} disabled={busy}>Delete subject</button>}
      </div>

      {editing && (
        <form className="add-form" onSubmit={renameChapter} style={{ marginTop: 12 }}>
          <input aria-label="New chapter name" value={editName} maxLength={80}
                 onChange={(e) => setEditName(e.target.value)} required autoFocus />
          <button className="btn btn-primary btn-sm" disabled={busy}>Save</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing(false)}>Cancel</button>
        </form>
      )}

      {lessons.length === 0 ? (
        <p className="muted" style={{ marginTop: 16 }}>
          Nothing here yet. Use "Add material in chat" to share a YouTube link, file or image.
        </p>
      ) : (
        <div className="video-list" style={{ marginTop: 16 }}>
          {lessons.map((v) => (
            <LessonCard key={v.id} v={v}>
              {s.chapters.length > 0 && (
                <select className="move-select" aria-label={`Move "${v.title}" to a chapter`}
                        value={v.chapter_id ?? ""} onChange={(e) => move(v.id, e.target.value)} disabled={busy}>
                  <option value="">No chapter</option>
                  {s.chapters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              )}
            </LessonCard>
          ))}
        </div>
      )}
    </>
  );
}