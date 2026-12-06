import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import api, { apiError } from "../api";
import { useAuth } from "../AuthContext";
import { useSubjects } from "../SubjectsContext";
import Markdown from "../components/Markdown";
import SaveTo from "../components/SaveTo";

const MAX_FILES = 3;
const MAX_MB = 10;
const LINK_HINT = {
  youtube: "Paste a YouTube link",
  file: "Paste a link to a PDF, document or web page",
};

const [chapterId, setChapterId] = useState(params.get("chapter") || "");
useEffect(() => {
  setSubjectId(params.get("subject") || "");
  setChapterId(params.get("chapter") || "");
}, [params]);

export default function Home() {
  const { user } = useAuth();
  const { subjects, refresh } = useSubjects();
  const [params] = useSearchParams();
  const [subjectId, setSubjectId] = useState(params.get("subject") || "");
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [files, setFiles] = useState([]);
  const [linkKind, setLinkKind] = useState(null); // "youtube" | "file" | null
  const [link, setLink] = useState("");
  const [menu, setMenu] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const endRef = useRef(null);
  const imgRef = useRef(null);
  const fileRef = useRef(null);

  useEffect(() => { setSubjectId(params.get("subject") || ""); }, [params]);
  useEffect(() => { endRef.current?.scrollIntoView({ block: "end" }); }, [messages, busy]);

  const first = (user?.displayName || user?.email?.split("@")[0] || "there").split(" ")[0];

  function pick(kind) {
    setMenu(false);
    if (kind === "image") imgRef.current?.click();
    else if (kind === "files") fileRef.current?.click();
    else setLinkKind(kind);
  }

  function addFiles(list) {
    setError("");
    const next = [...files];
    for (const f of list) {
      if (f.size > MAX_MB * 1024 * 1024) { setError(`${f.name} is bigger than ${MAX_MB} MB.`); continue; }
      if (next.length >= MAX_FILES) { setError(`You can attach up to ${MAX_FILES} files at a time.`); break; }
      next.push(f);
    }
    setFiles(next);
  }

  async function send() {
    const message = [text.trim(), link.trim()].filter(Boolean).join("\n");
    if ((!message && files.length === 0) || busy) return;
    setError("");

    const history = messages.filter((m) => m.text).slice(-8)
      .map((m) => ({ role: m.role, content: m.text }));
    setMessages((m) => [...m, { role: "user", text: message, files: files.map((f) => f.name) }]);

    const form = new FormData();
    form.append("message", message);
    if (subjectId) form.append("subject_id", subjectId);
    if (chapterId) form.append("chapter_id", chapterId);
    form.append("history", JSON.stringify(history));
    files.forEach((f) => form.append("files", f));

    setText(""); setLink(""); setLinkKind(null); setFiles([]);
    setBusy(true);
    try {
      const r = await api.post("/api/chat", form);
      setMessages((m) => [...m, {
        role: "assistant", text: r.data.reply, lessons: r.data.lessons, warnings: r.data.warnings,
      }]);
      if (r.data.lessons.length) refresh();
    } catch (e) {
      setMessages((m) => [...m, { role: "assistant", text: "", warnings: [apiError(e)] }]);
    } finally {
      setBusy(false);
    }
  }

  function onKey(e) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send();
    }
  }

  return (
    <section className="chat">
      <div className="chat-head">
        <h1>Study chat</h1>
        <div className="save-group">
  <SaveTo subjectId={subjectId} chapterId={chapterId}
          onChange={(s, c) => { setSubjectId(s); setChapterId(c); }} />
</div>
      </div>

      <div className="msgs" aria-live="polite">
        {messages.length === 0 && (
          <div className="welcome">
            <h2>Hi, {first}. What are we studying?</h2>
            <p className="muted">Ask a question, or share material and I'll turn it into notes and a timed test.</p>
            <div className="quick">
              <button className="btn btn-ghost" onClick={() => pick("youtube")}>YouTube link</button>
              <button className="btn btn-ghost" onClick={() => pick("file")}>File or web link</button>
              <button className="btn btn-ghost" onClick={() => pick("image")}>Image</button>
              <button className="btn btn-ghost" onClick={() => pick("files")}>File (PDF, Word, text)</button>
            </div>
          </div>
        )}

        {messages.map((m, i) => (
          <div key={i} className={`msg ${m.role}`}>
            {m.files?.length > 0 && (
              <div className="chips">{m.files.map((n, j) => <span className="chip" key={j}>{n}</span>)}</div>
            )}
            {m.text && (m.role === "assistant"
  ? <Markdown>{m.text}</Markdown>
  : <div className="msg-text">{m.text}</div>)}
            {m.lessons?.map((l) => (
              <div className="lesson" key={l.id}>
                <strong>{l.title}</strong>
                <div className="actions" style={{ marginTop: 8 }}>
                  <Link className="btn btn-ghost btn-sm" to={`/videos/${l.id}`}>Open notes</Link>
                  <Link className="btn btn-primary btn-sm" to={`/videos/${l.id}/test`}>Take timed test</Link>
                </div>
              </div>
            ))}
            {m.warnings?.map((w, j) => <p className="error" key={j}>{w}</p>)}
          </div>
        ))}

        {busy && <div className="msg assistant muted" role="status">Reading your material and writing notes. This can take up to a minute.</div>}
        <div ref={endRef} />
      </div>

      <div className="composer">
        {linkKind && (
          <div className="link-row">
            <input
              className="text-input"
              aria-label={LINK_HINT[linkKind]}
              placeholder={LINK_HINT[linkKind]}
              value={link}
              onChange={(e) => setLink(e.target.value)}
              autoFocus
            />
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setLinkKind(null); setLink(""); }}>Remove</button>
          </div>
        )}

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

        <textarea
          aria-label="Message"
          rows={2}
          placeholder="Ask a question or add material... (Enter to send, Shift+Enter for a new line)"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKey}
        />

        <div className="composer-row">
          <div className="menu-wrap" onKeyDown={(e) => e.key === "Escape" && setMenu(false)}>
            <button type="button" className="btn btn-ghost btn-sm" aria-haspopup="menu"
                    aria-expanded={menu} onClick={() => setMenu(!menu)}>+ Add material</button>
            {menu && (
              <div className="menu" role="menu">
                <button role="menuitem" onClick={() => pick("youtube")}>YouTube link<small>Notes and a test from a video</small></button>
                <button role="menuitem" onClick={() => pick("file")}>File or web link<small>A PDF, document or web page URL</small></button>
                <button role="menuitem" onClick={() => pick("image")}>Image<small>Photos of notes, slides, diagrams</small></button>
                <button role="menuitem" onClick={() => pick("files")}>File<small>PDF, Word (.docx), text</small></button>
              </div>
            )}
          </div>
          <button className="btn btn-primary btn-sm" onClick={send} disabled={busy}>{busy ? "Working..." : "Send"}</button>
        </div>

        <input ref={imgRef} type="file" hidden multiple accept="image/png,image/jpeg,image/webp,image/gif"
               onChange={(e) => { addFiles([...e.target.files]); e.target.value = ""; }} />
        <input ref={fileRef} type="file" hidden multiple accept=".pdf,.docx,.txt,.md,.csv"
               onChange={(e) => { addFiles([...e.target.files]); e.target.value = ""; }} />
        {error && <p className="error" role="alert" style={{ marginTop: 8 }}>{error}</p>}
      </div>
    </section>
  );
}