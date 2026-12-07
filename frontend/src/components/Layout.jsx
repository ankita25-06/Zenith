import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "../AuthContext";
import { useSubjects } from "../SubjectsContext";
import api, { apiError } from "../api";
import "../App.css";

const Mark = () => (
  <svg width="28" height="28" viewBox="0 0 32 32" fill="none" aria-hidden="true">
    <path d="M4 26 16 6l12 20" stroke="#06d6a0" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    <path d="m10.5 26 5.5-9.5L21.5 26" stroke="#06d6a0" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" opacity="0.55" />
  </svg>
);

  const [isAdmin, setIsAdmin] = useState(false);
  useEffect(() => {
    api.get("/api/auth/me").then((r) => setIsAdmin(Boolean(r.data.is_admin))).catch(() => {});
  }, []);

function AddSubjectModal({ onClose }) {
  const nav = useNavigate();
  const { refresh } = useSubjects();
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => {
    inputRef.current?.focus();
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const r = await api.post("/api/subjects", { name });
      await refresh();
      onClose();
      nav(`/subjects/${r.data.id}`);
    } catch (err) {
      setError(apiError(err));
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form className="modal card" role="dialog" aria-modal="true" aria-labelledby="add-subject-title" onSubmit={submit}>
        <h2 id="add-subject-title">Add a subject</h2>
        <input
          ref={inputRef}
          className="text-input"
          aria-label="Subject name"
          placeholder="e.g. Physics, Data Structures, History"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={80}
          required
        />
        {error && <p className="error" role="alert" style={{ marginTop: 12 }}>{error}</p>}
        <div className="actions">
          <button className="btn btn-primary" disabled={busy}>{busy ? "Adding..." : "Add subject"}</button>
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
        </div>
      </form>
    </div>
  );
}

export default function Layout() {
  const { user, logout } = useAuth();
  const { subjects, loaded } = useSubjects();
  const [adding, setAdding] = useState(false);

  return (
    <div className="shell">
      <header className="nav">
        <Link to="/" className="nav-brand"><Mark /> Zenith</Link>
        <nav>
          <NavLink to="/" end>Home</NavLink>
          <NavLink to="/tests">Tests</NavLink>
          <NavLink to="/analytics">Analytics</NavLink>
          {isAdmin && <NavLink to="/admin">Reports</NavLink>}
        </nav>
        <div className="nav-right">
          <button className="btn btn-primary btn-sm" onClick={() => setAdding(true)}>+ Subject</button>
          <span className="muted nav-user">{user?.displayName || user?.email}</span>
          <button className="btn btn-ghost btn-sm" onClick={logout}>Log out</button>
        </div>
      </header>

      <div className="shell-body">
        <aside className="sidebar" aria-label="Subjects">
          <h2>Subjects</h2>
          <NavLink to="/library" className="side-link"><span>All notes</span></NavLink>
          {subjects.map((s) => (
            <NavLink key={s.id} to={`/subjects/${s.id}`} className="side-link">
              <span>{s.name}</span>
              <span className="count">{s.lesson_count}</span>
            </NavLink>
          ))}
          {loaded && subjects.length === 0 && (
            <p className="muted small">No subjects yet. Add your first one to organise your notes.</p>
          )}
          <button className="side-add" onClick={() => setAdding(true)}>+ Add subject</button>
        </aside>
        <main className="page"><Outlet /></main>
      </div>

      {adding && <AddSubjectModal onClose={() => setAdding(false)} />}
    </div>
  );
}