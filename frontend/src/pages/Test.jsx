import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import api, { apiError } from "../api";

const DURATIONS = [5, 10, 15, 20, 30];
const LETTERS = "ABCDEF";
const pad = (n) => String(n).padStart(2, "0");
const fmt = (s) => {
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return h ? `${h}:${pad(m)}:${pad(sec)}` : `${pad(m)}:${pad(sec)}`;
};
const longTime = (m) => (m % 60 === 0 && m >= 60 ? `${m / 60} hour${m === 60 ? "" : "s"}` : `${m} minutes`);
const signed = (n) => (n > 0 ? `+${n}` : `−${Math.abs(n)}`);

export default function Test() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [answers, setAnswers] = useState({});
  const [numeric, setNumeric] = useState({});
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [started, setStarted] = useState(false);
  const [minutes, setMinutes] = useState(10);
  const [endAt, setEndAt] = useState(null);
  const [left, setLeft] = useState(0);
  const [timeUp, setTimeUp] = useState(false);
  const [section, setSection] = useState("");
  const [filter, setFilter] = useState("all");
  const answersRef = useRef({});
  const numericRef = useRef({});
  const doneRef = useRef(false);

  const qs = useMemo(() => data?.questions ?? [], [data]);
  const cfg = data?.config ?? {};
  const fixed = Boolean(cfg.duration_min);
  const sections = useMemo(() => [...new Set(qs.map((q) => q.subject).filter(Boolean))], [qs]);
  const current = sections.length > 1 ? section || sections[0] : null;
  const shown = current ? qs.filter((q) => q.subject === current) : qs;
  const number = useMemo(() => Object.fromEntries(qs.map((q, i) => [q.id, i + 1])), [qs]);

  const isAnswered = (q) =>
    q.qtype === "numeric" ? Boolean((numeric[q.id] || "").trim()) : answers[q.id] !== undefined;
  const answeredCount = qs.filter(isAnswered).length;

  useEffect(() => { answersRef.current = answers; numericRef.current = numeric; }, [answers, numeric]);

  useEffect(() => {
    api.get(`/api/videos/${id}/test`)
      .then((r) => {
        setData(r.data);
        const d = r.data.config?.duration_min;
        setMinutes(d || DURATIONS.find((x) => x >= r.data.questions.length) || 30);
      })
      .catch((e) => setError(apiError(e)));
  }, [id]);

  const submit = useCallback(async (auto = false) => {
    if (doneRef.current) return;
    doneRef.current = true;
    setError("");
    setBusy(true);
    setTimeUp(auto);
    try {
      const r = await api.post(`/api/videos/${id}/test/submit`, {
        answers: answersRef.current, numeric: numericRef.current,
      });
      setResult(r.data);
      setEndAt(null);
      window.scrollTo({ top: 0 });
    } catch (e) {
      doneRef.current = false;
      setError(apiError(e));
    } finally {
      setBusy(false);
    }
  }, [id]);

  // countdown, computed from the end time so it stays accurate in background tabs
  useEffect(() => {
    if (!endAt) return;
    const tick = () => {
      const s = Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
      setLeft(s);
      if (s === 0) { clearInterval(timer); submit(true); }
    };
    const timer = setInterval(tick, 500);
    tick();
    return () => clearInterval(timer);
  }, [endAt, submit]);

  // warn before reload or close while a test is running
  useEffect(() => {
    if (!started || result) return;
    const warn = (e) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [started, result]);

  function start() {
    doneRef.current = false;
    setAnswers({}); setNumeric({}); setResult(null); setTimeUp(false); setFilter("all");
    setSection(""); setStarted(true);
    if (minutes > 0) {
      setEndAt(Date.now() + minutes * 60000);
      setLeft(minutes * 60);
    }
  }

  function retake() {
    setStarted(false); setResult(null); setAnswers({}); setNumeric({}); setEndAt(null);
    window.scrollTo({ top: 0 });
  }

  function clearAnswer(q) {
    if (q.qtype === "numeric") setNumeric({ ...numeric, [q.id]: "" });
    else { const next = { ...answers }; delete next[q.id]; setAnswers(next); }
  }

  if (error && !data) return <p className="error">{error}</p>;
  if (!data) return <p className="muted">Loading...</p>;

  /* ---------------- result + solutions ---------------- */
  if (result) {
    const rows = result.review.filter((r) =>
      filter === "all" ||
      (filter === "wrong" && r.attempted && !r.is_correct) ||
      (filter === "skipped" && !r.attempted) ||
      (filter === "correct" && r.is_correct));
    const numOf = Object.fromEntries(result.review.map((r, i) => [r.question_id, i + 1]));
    const subjects = Object.entries(result.by_subject || {});
    const filters = [
      ["all", `All (${result.review.length})`],
      ["wrong", `Wrong (${result.wrong})`],
      ["skipped", `Not attempted (${result.unattempted})`],
      ["correct", `Correct (${result.correct})`],
    ];
    return (
      <>
        <Link to={`/videos/${id}`} className="back">← Back to notes</Link>
        <h1>Your result</h1>
        {timeUp && <p className="error">Time's up. Your answers were submitted automatically.</p>}

        <div className="card center">
          <div className="score">{result.marks} / {result.max_marks}</div>
          <p className="muted">
            {result.correct} correct · {result.wrong} wrong · {result.unattempted} not attempted
          </p>
          <p className="muted">{result.percent}% of the maximum marks</p>
        </div>

        {subjects.length > 0 && (
          <section className="card">
            <h2>By subject</h2>
            {subjects.map(([name, s]) => {
              const pct = s.max ? Math.round((100 * Math.max(s.marks, 0)) / s.max) : 0;
              return (
                <div className="row" key={name}>
                  <div>
                    <div className="row-label">{name}</div>
                    <div className={"bar" + (pct < 60 ? " weak" : "")}><span style={{ width: `${pct}%` }} /></div>
                  </div>
                  <span className="muted">{s.marks}/{s.max}</span>
                </div>
              );
            })}
          </section>
        )}

        <section className="card">
          <h2>By topic</h2>
          {Object.entries(result.by_topic).map(([topic, s]) => {
            const pct = Math.round((100 * s.right) / s.total);
            return (
              <div className="row" key={topic}>
                <div>
                  <div className="row-label">{topic}</div>
                  <div className={"bar" + (pct < 60 ? " weak" : "")}><span style={{ width: `${pct}%` }} /></div>
                </div>
                <span className="muted">{s.right}/{s.total}</span>
              </div>
            );
          })}
        </section>

        <h2 className="section-title">Solutions</h2>
        <div className="tabs" role="group" aria-label="Filter questions">
          {filters.map(([k, label]) => (
            <button type="button" key={k} className={"tab" + (filter === k ? " on" : "")}
                    aria-pressed={filter === k} onClick={() => setFilter(k)}>{label}</button>
          ))}
        </div>

        {rows.length === 0 && <p className="muted">Nothing to show here.</p>}
        {rows.map((r) => (
          <div key={r.question_id} className={"card review " + (r.is_correct ? "correct" : "wrong")}>
            <div className="chips" style={{ margin: 0 }}>
              {r.subject && <span className="chip alt">{r.subject}</span>}
              <span className="chip">{r.topic}</span>
            </div>
            <h3>{numOf[r.question_id]}. {r.question}</h3>

            {r.qtype === "mcq" ? (
              r.options.map((o, idx) => {
                const right = idx === r.correct_answer;
                const mine = idx === r.your_answer;
                return (
                  <div key={idx} className={"ropt" + (right ? " right" : mine ? " wrong" : "")}>
                    {LETTERS[idx]}. {o}
                    {right && <strong> · Correct answer</strong>}
                    {mine && !right && <strong> · Your answer</strong>}
                    {mine && right && <strong> · Your answer</strong>}
                  </div>
                );
              })
            ) : (
              <p>
                Your answer: {r.attempted ? r.your_answer : "Not attempted"} · Correct answer: <strong>{r.correct_answer}</strong>
              </p>
            )}
            {r.qtype === "mcq" && !r.attempted && <p className="muted">Not attempted.</p>}

            <div className="solution"><strong>Solution</strong>{"\n"}{r.solution}</div>
          </div>
        ))}

        <div className="actions">
          <button className="btn btn-primary" onClick={retake}>Retake test</button>
          <Link className="btn btn-ghost" to="/tests">All tests</Link>
          <Link className="btn btn-ghost" to="/analytics">See analytics</Link>
        </div>
      </>
    );
  }

  /* ---------------- start screen ---------------- */
  if (!started) {
    const mk = cfg.marking;
    const hasNumeric = qs.some((q) => q.qtype === "numeric");
    return (
      <>
        <Link to={`/videos/${id}`} className="back">← Back to notes</Link>
        <h1>{data.title}</h1>
        <div className="card">
          {cfg.label && <span className="chip">{cfg.label}</span>}
          <p>{qs.length} questions{sections.length > 1 && <> · {sections.map((s) => `${s} ${qs.filter((q) => q.subject === s).length}`).join(" · ")}</>}</p>
          {mk && (
            <p className="muted">
              Marking: {signed(mk.mcq[0])} for a correct answer, {mk.mcq[1] === 0 ? "no negative marking" : `${signed(mk.mcq[1])} for a wrong answer`}, 0 if you skip.
              {hasNumeric && " Numerical questions take whole-number answers."}
            </p>
          )}
          {fixed ? (
            <p>Time limit: <strong>{longTime(cfg.duration_min)}</strong>. The test submits itself when time runs out.</p>
          ) : (
            <label className="save-to" style={{ margin: "12px 0" }}>
              Time limit
              <select value={minutes} onChange={(e) => setMinutes(Number(e.target.value))}>
                {DURATIONS.map((d) => <option key={d} value={d}>{d} minutes</option>)}
                <option value={0}>No timer</option>
              </select>
            </label>
          )}
          <p className="muted small">Solutions for every question appear after the test ends.</p>
          {cfg.ai_generated && (
            <p className="muted small">Questions are AI-generated practice material, not real past papers. If a solution looks wrong, check your textbook.</p>
          )}
          <div className="actions"><button className="btn btn-primary" onClick={start}>Start test</button></div>
        </div>
      </>
    );
  }

  /* ---------------- running ---------------- */
  const low = minutes > 0 && left <= 60;
  return (
    <>
      <div className="timer-bar">
        {minutes > 0 ? (
          <div>
            <span className={"timer" + (low ? " low" : "")} role="timer">{fmt(left)}</span>
            {low && <span className="muted"> Less than a minute left</span>}
          </div>
        ) : <span className="muted">No timer</span>}
        <span className="muted">{answeredCount} / {qs.length} answered</span>
        <button className="btn btn-primary btn-sm" onClick={() => submit(false)} disabled={busy}>
          {busy ? "Scoring..." : "Submit"}
        </button>
      </div>
      <span className="sr-only" aria-live="assertive">
        {left === 600 ? "Ten minutes left" : left === 60 ? "One minute left" : left === 10 ? "Ten seconds left" : ""}
      </span>

      {sections.length > 1 && (
        <div className="tabs" role="group" aria-label="Sections">
          {sections.map((s) => (
            <button type="button" key={s} className={"tab" + (current === s ? " on" : "")}
                    aria-pressed={current === s} onClick={() => setSection(s)}>{s}</button>
          ))}
        </div>
      )}

      {qs.length > 10 && (
        <div className="palette" role="group" aria-label="Question palette">
          {shown.map((q) => (
            <button type="button" key={q.id} className={"pal-btn" + (isAnswered(q) ? " on" : "")}
                    aria-label={`Question ${number[q.id]}, ${isAnswered(q) ? "answered" : "not answered"}`}
                    onClick={() => document.getElementById(`q-${q.id}`)?.scrollIntoView({ behavior: "smooth", block: "start" })}>
              {number[q.id]}
            </button>
          ))}
        </div>
      )}

      {shown.map((q) => (
        <div className="card qcard" id={`q-${q.id}`} key={q.id}
             role={q.qtype === "mcq" ? "radiogroup" : "group"} aria-label={`Question ${number[q.id]}`}>
          <div className="chips" style={{ margin: 0 }}>
            {q.subject && <span className="chip alt">{q.subject}</span>}
            <span className="chip">{q.topic}</span>
            {q.qtype === "numeric" && <span className="chip alt">Numerical</span>}
          </div>
          <p className="q-text">{number[q.id]}. {q.question}</p>

          {q.qtype === "mcq" ? (
            q.options.map((o, idx) => (
              <label key={idx} className={"opt" + (answers[q.id] === idx ? " on" : "")}>
                <input type="radio" name={`q${q.id}`} checked={answers[q.id] === idx}
                       onChange={() => setAnswers({ ...answers, [q.id]: idx })} />
                <span>{LETTERS[idx]}. {o}</span>
              </label>
            ))
          ) : (
            <input className="text-input num" inputMode="numeric" placeholder="Enter a whole number"
                   aria-label={`Answer for question ${number[q.id]}`}
                   value={numeric[q.id] ?? ""}
                   onChange={(e) => { if (/^-?\d*$/.test(e.target.value)) setNumeric({ ...numeric, [q.id]: e.target.value }); }} />
          )}
          {isAnswered(q) && (
            <button type="button" className="btn btn-ghost btn-sm" style={{ marginTop: 10 }} onClick={() => clearAnswer(q)}>
              Clear response
            </button>
          )}
        </div>
      ))}

      {error && <p className="error">{error}</p>}
      <div className="actions">
        <button className="btn btn-primary" onClick={() => submit(false)} disabled={busy}>
          {busy ? "Scoring..." : "Submit test"}
        </button>
      </div>
    </>
  );
}