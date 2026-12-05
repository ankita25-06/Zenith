import { useEffect, useRef, useState } from "react";
import api, { apiError } from "../api";
import { useSubjects } from "../SubjectsContext";

const OK_EXT = [".pdf", ".docx", ".txt", ".md", ".csv", ".png", ".jpg", ".jpeg", ".webp", ".gif"];
const MAX_FILES = 10;
const MAX_MB = 10;
const okFile = (f) => OK_EXT.some((e) => f.name.toLowerCase().endsWith(e));
const signed = (n) => (n > 0 ? `+${n}` : `−${Math.abs(n)}`);

export default function CreateTest({ onStarted }) {
  const { subjects } = useSubjects();
  const [presets, setPresets] = useState(null);
  const [mode, setMode] = useState("custom");        // custom | jee_main | neet
  const [source, setSource] = useState("topics");    // topics | material | notes
  const [text, setText] = useState("");
  const [files, setFiles] = useState([]);
  const [notesSubject, setNotesSubject] = useState("");
  const [count, setCount] = useState(15);
  const [minutes, setMinutes] = useState("");
  const [difficulty, setDifficulty] = useState("mixed");
  const [size, setSize] = useState("full");
  const [saveTo, setSaveTo] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [skipped, setSkipped] = useState("");
  const fileRef = useRef(null);
  const folderRef = useRef(null);

  useEffect(() => {
    api.get("/api/tests/presets").then((r) => setPresets(r.data)).catch((e) => setError(apiError(e)));
  }, []);

  function addFiles(list) {
    setError("");
    const picked = [...list];
    const usable = picked.filter((f) => okFile(f) && f.size <= MAX_MB * 1024 * 1024);
    const room = MAX_FILES - files.length;
    const added = usable.slice(0, Math.max(room, 0));
    setFiles([...files, ...added]);
    const lost = picked.length - added.length;
    setSkipped(lost > 0
      ? `Added ${added.length} of ${picked.length}. Only PDF, Word, text and image files up to ${MAX_MB} MB are used, ${MAX_FILES} files at most.`
      : "");
  }

  async function submit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    const form = new FormData();
    form.append("kind", mode === "custom" ? source : "exam");
    if (mode === "custom") {
      form.append("text", text);
      form.append("count", String(count));
      if (minutes) form.append("minutes", String(minutes));
      form.append("difficulty", difficulty);
      if (source === "notes" && notesSubject) form.append("notes_subject_id", notesSubject);
      if (source === "material") files.forEach((f) => form.append("files", f));
    } else {
      form.append("exam", mode);
      form.append("size", size);
    }
    if (saveTo) form.append("subject_id", saveTo);
    try {
      await api.post("/api/tests/generate", form);
      setText(""); setFiles([]); setSkipped("");
      onStarted();
    } catch (err) {
      setError(apiError(err));
    } finally {
      setBusy(false);
    }
  }

  const ex = mode !== "custom" ? presets?.exams?.[mode] : null;
  const pack = ex ? ex[size] : null;

  return (
    <form className="card" onSubmit={submit}>
      <h2>Create a test</h2>

      <div className="choices" role="radiogroup" aria-label="Test type">
        {[
          ["custom", "Custom test", "Your topics, text, files or notes"],
          ["jee_main", "JEE Main mock", "Exam pattern, timer and marking"],
          ["neet", "NEET UG mock", "Exam pattern, timer and marking"],
        ].map(([key, title, desc]) => (
          <label key={key} className={"choice" + (mode === key ? " on" : "")}>
            <input type="radio" name="mode" checked={mode === key} onChange={() => setMode(key)} />
            <strong>{title}</strong>
            <span className="muted small">{desc}</span>
          </label>
        ))}
      </div>

      {mode === "custom" && (
        <>
          <div className="tabs" role="group" aria-label="Where should the questions come from?">
            {[["topics", "Topics (no reference)"], ["material", "Text or files"], ["notes", "My notes"]].map(([k, label]) => (
              <button type="button" key={k} className={"tab" + (source === k ? " on" : "")}
                      aria-pressed={source === k} onClick={() => setSource(k)}>{label}</button>
            ))}
          </div>

          {source === "topics" && (
            <div className="field">
              <label htmlFor="ct-topics">Topics</label>
              <textarea id="ct-topics" value={text} onChange={(e) => setText(e.target.value)}
                        placeholder="e.g. Newton's laws, work and energy, thermodynamics (Class 11 Physics)" />
            </div>
          )}

          {source === "material" && (
            <>
              <div className="field">
                <label htmlFor="ct-text">Paste text (optional)</label>
                <textarea id="ct-text" value={text} onChange={(e) => setText(e.target.value)}
                          placeholder="Paste notes or a chapter here..." />
              </div>
              <div className="actions" style={{ marginTop: 0 }}>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => fileRef.current?.click()}>Add files</button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => folderRef.current?.click()}>Add a folder</button>
              </div>
              <input ref={fileRef} type="file" hidden multiple accept={OK_EXT.join(",")}
                     onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
              <input ref={folderRef} type="file" hidden multiple webkitdirectory=""
                     onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
              {files.length > 0 && (
                <div className="chips">
                  {files.map((f, i) => (
                    <span className="chip" key={i}>
                      {f.name}
                      <button type="button" className="chip-x" aria-label={`Remove ${f.name}`}
                              onClick={() => setFiles(files.filter((_, j) => j !== i))}>×</button>
                    </span>
                  ))}
                </div>
              )}
              {skipped && <p className="muted small">{skipped}</p>}
            </>
          )}

          {source === "notes" && (
            <div className="field">
              <label htmlFor="ct-notes">Use notes from</label>
              <select id="ct-notes" value={notesSubject} onChange={(e) => setNotesSubject(e.target.value)}>
                <option value="">My latest notes (all subjects)</option>
                {subjects.map((s) => <option key={s.id} value={String(s.id)}>{s.name}</option>)}
              </select>
            </div>
          )}

          <div className="field-row">
            <div className="field">
              <label htmlFor="ct-count">Questions (5 to 50)</label>
              <input id="ct-count" type="number" min={5} max={50} value={count}
                     onChange={(e) => setCount(Number(e.target.value) || 5)} />
            </div>
            <div className="field">
              <label htmlFor="ct-min">Time limit in minutes</label>
              <input id="ct-min" type="number" min={1} max={300} value={minutes} placeholder={`${Math.max(5, count)} (default)`}
                     onChange={(e) => setMinutes(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="ct-diff">Difficulty</label>
              <select id="ct-diff" value={difficulty} onChange={(e) => setDifficulty(e.target.value)}>
                <option value="mixed">Mixed</option>
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </select>
            </div>
          </div>
        </>
      )}

      {mode !== "custom" && (
        <>
          <div className="field">
            <label htmlFor="ct-size">Paper size</label>
            <select id="ct-size" value={size} onChange={(e) => setSize(e.target.value)}>
              <option value="full">Full paper</option>
              <option value="short">Short practice (about one third, proportional timer)</option>
            </select>
          </div>
          {ex && pack && (
            <p className="notice">
              {pack.questions} questions in {pack.minutes} minutes ·{" "}
              {pack.sections.map((s) => `${s.subject} ${s.mcq + s.numeric}`).join(" · ")}<br />
              Marking: {signed(ex.marking.mcq[0])} correct, {signed(ex.marking.mcq[1])} wrong, 0 if skipped.
              {pack.sections.some((s) => s.numeric > 0) && " Numerical questions take whole-number answers."}<br />
              <span className="muted">{ex.note} Check the official bulletin for the latest rules.</span>
            </p>
          )}
        </>
      )}

      <div className="field">
        <label htmlFor="ct-save">Save to subject</label>
        <select id="ct-save" value={saveTo} onChange={(e) => setSaveTo(e.target.value)}>
          <option value="">No subject</option>
          {subjects.map((s) => <option key={s.id} value={String(s.id)}>{s.name}</option>)}
        </select>
      </div>

      <p className="muted small">
        Questions are AI-generated practice material, not real past papers. Solutions can occasionally be wrong,
        so check anything important with your textbook or teacher. A full paper can take a few minutes
        {presets ? ` (limit ${presets.daily_limit} generated tests a day)` : ""}.
      </p>

      {error && <p className="error" role="alert">{error}</p>}
      <div className="actions">
        <button className="btn btn-primary" disabled={busy || (mode !== "custom" && !presets)}>
          {busy ? "Starting..." : "Create test"}
        </button>
      </div>
    </form>
  );
}