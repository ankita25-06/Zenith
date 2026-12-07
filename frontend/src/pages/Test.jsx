import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import api, { apiError } from "../api";
import ReportQuestion from "../components/ReportQuestion";

const DURATIONS = [5, 10, 15, 20, 30];
const LETTERS = "ABCDEF";
const pad = (n) => String(n).padStart(2, "0");
const fmt = (s) => {
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${pad(m)}:${pad(s % 60)}`;
};
const mmss = (s) => `${Math.floor(s / 60)}:${pad(s % 60)}`;
const longTime = (m) => (m % 60 === 0 && m >= 60 ? `${m / 60} hour${m === 60 ? "" : "s"}` : `${m} minutes`);
const signed = (n) => (n > 0 ? `+${n}` : `−${Math.abs(n)}`);
const STATE_TEXT = {
  "not-visited": "not visited", "not-answered": "not answered", answered: "answered",
  marked: "marked for review", "answered-marked": "answered and marked for review",
};

export default function Test() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [answers, setAnswers] = useState({});
  const [numeric, setNumeric] = useState({});
  const [flagged, setFlagged] = useState({});
  const [visited, setVisited] = useState({});
  const [idx, setIdx] = useState(0);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [started, setStarted] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [minutes, setMinutes] = useState(10);
  const [endAt, setEndAt] = useState(null);
  const [left, setLeft] = useState(0);
  const [timeUp, setTimeUp] = useState(false);
  const [filter, setFilter] = useState("all");

  const live = useRef({ answers: {}, numeric: {}, flagged: {}, qid: null });
  const times = useRef({});
  const enteredAt = useRef(0);
  const doneRef = useRef(false);
  const headingRef = useRef(null);

  const qs = useMemo(() => data?.questions ?? [], [data]);
  const cfg = data?.config ?? {};
  const fixed = Boolean(cfg.duration_min);
  const cur = qs[idx];
  const sections = useMemo(() => [...new Set(qs.map((q) => q.subject).filter(Boolean))], [qs]);
  const curSection = sections.length > 1 ? cur?.subject : null;
  const paletteQs = curSection ? qs.filter((q) => q.subject === curSection) : qs;
  const number = useMemo(() => Object.fromEntries(qs.map((q, i) => [q.id, i + 1])), [qs]);

  useEffect(() => { live.current = { answers, numeric, flagged, qid: cur?.id ?? null }; });

  const isAnswered = (q) =>
    q.qtype === "numeric" ? Boolean((numeric[q.id] || "").trim()) : answers[q.id] !== undefined;
  const stateOf = (q) => {
    const a = isAnswered(q), m = Boolean(flagged[q.id]);
    if (a && m) return "answered-marked";
    if (m) return "marked";
    if (a) return "answered";
    return visited[q.id] ? "not-answered" : "not-visited";
  };
  const answeredCount = qs.filter(isAnswered).length;
  const markedCount = Object.keys(flagged).length;

  useEffect(() => {
    api.get(`/api/videos/${id}/test`)
      .then((r) => {
        setData(r.data);
        const d = r.data.config?.duration_min;
        setMinutes(d || DURATIONS.find((x) => x >= r.data.questions.length) || 30);
      })
      .catch((e) => setError(apiError(e)));
  }, [id]);

  const flushTime = useCallback(() => {
    const qid = live.current.qid;
    if (qid && enteredAt.current) {
      times.current[qid] = (times.current[qid] || 0) + (Date.now() - enteredAt.current) / 1000;
    }
    enteredAt.current = Date.now();
  }, []);

  const submit = useCallback(async (auto = false) => {
    if (doneRef.current) return;
    doneRef.current = true;
    flushTime();
    setConfirming(false);
    setError("");
    setBusy(true);
    setTimeUp(auto);
    const { answers: a, numeric: nm, flagged: fl } = live.current;
    const t = Object.fromEntries(Object.entries(times.current).map(([k, v]) => [k, Math.round(v)]));
    try {
      const r = await api.post(`/api/videos/${id}/test/submit`, {
        answers: a, numeric: nm, flagged: Object.keys(fl).map(Number), times: t,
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
  }, [id, flushTime]);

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

  // move keyboard and screen-reader focus to the new question
  useEffect(() => { if (started && !result) headingRef.current?.focus(); }, [idx, started, result]);

  // Esc closes the submit dialog
  useEffect(() => {
    if (!confirming) return;
    const onKey = (e) => e.key === "Escape" && setConfirming(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [confirming]);

  function go(n) {
    if (n < 0 || n >= qs.length || n === idx) return;
    flushTime();
    setIdx(n);
    setVisited((v) => ({ ...v, [qs[n].id]: true }));
  }

  function start() {
    doneRef.current = false;
    times.current = {};
    setAnswers({}); setNumeric({}); setFlagged({}); setIdx(0);
    setVisited(qs[0] ? { [qs[0].id]: true } : {});
    setResult(null); setTimeUp(false); setFilter("all"); setConfirming(false);
    setStarted(true);
    enteredAt.current = Date.now();
    live.current.qid = qs[0]?.id ?? null;
    if (minutes > 0) {
      setEndAt(Date.now() + minutes * 60000);
      setLeft(minutes * 60);
    }
  }

  function retake() {
    setStarted(false); setResult(null); setEndAt(null);
    window.scrollTo({ top: 0 });
  }

  const toggleFlag = () => setFlagged((f) => {
    const n = { ...f };
    if (n[cur.id]) delete n[cur.id]; else n[cur.id] = true;
    return n;
  });

  function clearAnswer() {
    if (cur.qtype === "numeric") setNumeric({ ...numeric, [cur.id]: "" });
    else { const n = { ...answers }; delete n[cur.id]; setAnswers(n); }
  }

  if (error && !data) return <p className="error">{error}</p>;
  if (!data) return <p className="muted">Loading...</p>;

  /* ---------------- result + solutions ---------------- */
  if (result) {
    const numOf = Object.fromEntries(result.review.map((r, i) => [r.question_id, i + 1]));
    const subjects = Object.entries(result.by_subject || {});
    const markedN = result.review.filter((r) => r.flagged).length;
    const rows = result.review.filter((r) =>
      filter === "all" ||
      (filter === "wrong" && r.attempted && !r.is_correct) ||
      (filter === "skipped" && !r.attempted) ||
      (filter === "correct" && r.is_correct) ||
      (filter === "marked" && r.flagged));
    const filters = [
      ["all", `All (${result.review.length})`],
      ["wrong", `Wrong (${result.wrong})`],
      ["skipped", `Not attempted (${result.unattempted})`],
      ["correct", `Correct (${result.correct})`],
      ["marked", `Marked for review (${markedN})`],
    ];
    const tm = result.time;
    return (
      <>
        <Link to={`/videos/${id}`} className="back">← Back to notes</Link>
        <h1>Your result</h1>
        {timeUp && <p className="error">Time's up. Your answers were submitted automatically.</p>}

        <div className="card center">
          <div className="score">{result.marks} / {result.max_marks}</div>
          <p className="muted">{result.correct} correct · {result.wrong} wrong · {result.unattempted} not attempted</p>
          <p className="muted">{result.percent}% of the maximum marks</p>
        </div>

        {tm && tm.total_seconds > 0 && (
          <section className="card">
            <h2>Time</h2>
            <p>Total {fmt(tm.total_seconds)} · about {mmss(tm.average_seconds)} per question</p>
            {Object.keys(tm.by_subject).length > 0 && (
              <p className="muted">{Object.entries(tm.by_subject).map(([s, t]) => `${s} ${fmt(t)}`).join(" · ")}</p>
            )}
            {tm.slowest.length > 0 && (
              <>
                <p className="muted small" style={{ marginBottom: 4 }}>Questions that took longest</p>
                <div className="chips">
                  {tm.slowest.map((s) => (
                    <span className={"chip " + (s.attempted && !s.is_correct ? "weak" : "alt")} key={s.question_id}>
                      Q{numOf[s.question_id]} · {mmss(s.seconds)}{s.attempted ? (s.is_correct ? " · correct" : " · wrong") : " · skipped"}
                    </span>
                  ))}
                </div>
              </>
            )}
          </section>
        )}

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
              <span className="chip alt">Time {mmss(r.time_spent)}</span>
              {r.flagged && <span className="chip alt">Marked for review</span>}
            </div>
            <h3>{numOf[r.question_id]}. {r.question}</h3>

            {r.qtype === "mcq" ? (
              r.options.map((o, i) => {
                const right = i === r.correct_answer;
                const mine = i === r.your_answer;
                return (
                  <div key={i} className={"ropt" + (right ? " right" : mine ? " wrong" : "")}>
                    {LETTERS[i]}. {o}
                    {right && <strong> · Correct answer</strong>}
                    {mine && <strong> · Your answer</strong>}
                  </div>
                );
              })
            ) : (
              <p>Your answer: {r.attempted ? r.your_answer : "Not attempted"} · Correct answer: <strong>{r.correct_answer}</strong></p>
            )}
            {r.qtype === "mcq" && !r.attempted && <p className="muted">Not attempted.</p>}

            <div className="solution"><strong>Solution</strong>{"\n"}{r.solution}</div>
            <div style={{ marginTop: 10 }}><ReportQuestion qid={r.question_id} reported={r.reported} /></div>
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
          <p className="muted small">
            You see one question at a time. Use the question palette to jump around, and "Mark for review"
            for questions you want to come back to. The time you spend on each question is recorded for your results.
            Solutions appear after the test ends.
          </p>
          {cfg.ai_generated && (
            <p className="muted small">Questions are AI-generated practice material, not real past papers. If a solution looks wrong, use "Report a problem" after the test.</p>
          )}
          <div className="actions"><button className="btn btn-primary" onClick={start}>Start test</button></div>
        </div>
      </>
    );
  }

  /* ---------------- running ---------------- */
  const low = minutes > 0 && left <= 60;
  const isLast = idx === qs.length - 1;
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
        <button className="btn btn-primary btn-sm" onClick={() => setConfirming(true)} disabled={busy}>Submit</button>
      </div>
      <span className="sr-only" aria-live="assertive">
        {left === 600 ? "Ten minutes left" : left === 60 ? "One minute left" : left === 10 ? "Ten seconds left" : ""}
      </span>

      {sections.length > 1 && (
        <div className="tabs" role="group" aria-label="Sections">
          {sections.map((s) => (
            <button type="button" key={s} className={"tab" + (curSection === s ? " on" : "")}
                    aria-pressed={curSection === s}
                    onClick={() => go(qs.findIndex((q) => q.subject === s))}>{s}</button>
          ))}
        </div>
      )}

      <div className="exam">
        <section className="card qcard" aria-labelledby="q-heading">
          <h2 id="q-heading" className="q-heading" tabIndex={-1} ref={headingRef}>
            Question {idx + 1} of {qs.length}
          </h2>
          <div className="chips" style={{ margin: "6px 0" }}>
            {cur.subject && <span className="chip alt">{cur.subject}</span>}
            <span className="chip">{cur.topic}</span>
            {cur.qtype === "numeric" && <span className="chip alt">Numerical</span>}
            {flagged[cur.id] && <span className="chip alt">Marked for review</span>}
          </div>
          <p className="q-text">{cur.question}</p>

          {cur.qtype === "mcq" ? (
            <div role="radiogroup" aria-labelledby="q-heading">
              {cur.options.map((o, i) => (
                <label key={i} className={"opt" + (answers[cur.id] === i ? " on" : "")}>
                  <input type="radio" name={`q${cur.id}`} checked={answers[cur.id] === i}
                         onChange={() => setAnswers({ ...answers, [cur.id]: i })} />
                  <span>{LETTERS[i]}. {o}</span>
                </label>
              ))}
            </div>
          ) : (
            <input className="text-input num" inputMode="numeric" placeholder="Enter a whole number"
                   aria-label={`Answer for question ${idx + 1}`} value={numeric[cur.id] ?? ""}
                   onChange={(e) => { if (/^-?\d*$/.test(e.target.value)) setNumeric({ ...numeric, [cur.id]: e.target.value }); }} />
          )}

          <div className="actions">
            <button className="btn btn-ghost btn-sm" onClick={() => go(idx - 1)} disabled={idx === 0}>Previous</button>
            <button className="btn btn-ghost btn-sm" onClick={toggleFlag} aria-pressed={Boolean(flagged[cur.id])}>
              {flagged[cur.id] ? "Unmark review" : "Mark for review"}
            </button>
            <button className="btn btn-ghost btn-sm" onClick={clearAnswer} disabled={!isAnswered(cur)}>Clear response</button>
            {isLast ? (
              <button className="btn btn-primary btn-sm" onClick={() => setConfirming(true)}>Finish</button>
            ) : (
              <button className="btn btn-primary btn-sm" onClick={() => go(idx + 1)}>Save &amp; next</button>
            )}
          </div>
          {error && <p className="error" role="alert" style={{ marginTop: 12 }}>{error}</p>}
        </section>

        <aside className="card exam-side" aria-label="Question palette">
          <h2>{curSection || "Questions"}</h2>
          <div className="palette">
            {paletteQs.map((q) => {
              const st = stateOf(q);
              return (
                <button type="button" key={q.id} className={`pal-btn ${st}`}
                        aria-current={q.id === cur.id ? "true" : undefined}
                        aria-label={`Question ${number[q.id]}, ${STATE_TEXT[st]}`}
                        onClick={() => go(number[q.id] - 1)}>
                  {number[q.id]}
                </button>
              );
            })}
          </div>
          <ul className="legend">
            <li><span className="pal-btn answered" aria-hidden="true" />Answered</li>
            <li><span className="pal-btn not-answered" aria-hidden="true" />Not answered</li>
            <li><span className="pal-btn not-visited" aria-hidden="true" />Not visited</li>
            <li><span className="pal-btn marked" aria-hidden="true" />Marked for review</li>
            <li><span className="pal-btn answered-marked" aria-hidden="true" />Answered and marked</li>
          </ul>
        </aside>
      </div>

      {confirming && (
        <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && setConfirming(false)}>
          <div className="modal card" role="dialog" aria-modal="true" aria-labelledby="confirm-title">
            <h2 id="confirm-title">Submit the test?</h2>
            <p>Answered: {answeredCount} · Not answered: {qs.length - answeredCount} · Marked for review: {markedCount}</p>
            {qs.length - answeredCount > 0 && <p className="muted small">Unanswered questions score 0.</p>}
            <div className="actions">
              <button className="btn btn-primary" onClick={() => submit(false)} disabled={busy}>
                {busy ? "Scoring..." : "Submit now"}
              </button>
              <button className="btn btn-ghost" onClick={() => setConfirming(false)}>Keep working</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}