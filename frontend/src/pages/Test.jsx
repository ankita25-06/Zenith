import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import api, { apiError } from "../api";

const DURATIONS = [5, 10, 15, 20, 30]; // minutes
const fmt = (s) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

export default function Test() {
  const { id } = useParams();
  const [qs, setQs] = useState(null);
  const [answers, setAnswers] = useState({});
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [started, setStarted] = useState(false);
  const [minutes, setMinutes] = useState(10);     // 0 = untimed
  const [endAt, setEndAt] = useState(null);
  const [left, setLeft] = useState(0);
  const [timeUp, setTimeUp] = useState(false);
  const answersRef = useRef({});
  const doneRef = useRef(false);

  useEffect(() => { answersRef.current = answers; }, [answers]);

  useEffect(() => {
    api.get(`/api/videos/${id}/test`)
      .then((r) => {
        setQs(r.data);
        setMinutes(DURATIONS.find((d) => d >= r.data.length) ?? 30);  // about 1 minute per question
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
      const r = await api.post(`/api/videos/${id}/test/submit`, { answers: answersRef.current });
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

  // countdown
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

  // warn before reload/close while a test is running
  useEffect(() => {
    if (!started || result) return;
    const warn = (e) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [started, result]);

  function start() {
    doneRef.current = false;
    setAnswers({});
    setResult(null);
    setTimeUp(false);
    setStarted(true);
    if (minutes > 0) {
      setEndAt(Date.now() + minutes * 60000);
      setLeft(minutes * 60);
    }
  }

  function retake() {
    setStarted(false);
    setResult(null);
    setAnswers({});
    setEndAt(null);
    window.scrollTo({ top: 0 });
  }

  if (error && !qs) return <p className="error">{error}</p>;
  if (!qs) return <p className="muted">Loading...</p>;

  /* ---------- result ---------- */
  if (result) {
    const byId = Object.fromEntries(qs.map((q) => [q.id, q]));
    return (
      <>
        <Link to={`/videos/${id}`} className="back">← Back to notes</Link>
        <h1>Your result</h1>
        {timeUp && <p className="error">Time's up. Your answers were submitted automatically.</p>}

        <div className="card center">
          <div className="score">{result.score} / {result.total}</div>
          <p className="muted">{result.percent}% correct</p>
        </div>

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

        <h2 className="section-title">Review</h2>
        {result.review.map((r, i) => {
          const q = byId[r.question_id];
          return (
            <div key={r.question_id} className={"card review " + (r.is_correct ? "correct" : "wrong")}>
              <span className="chip">{r.topic}</span>
              <h3>{i + 1}. {r.question}</h3>
              <p>Your answer: {r.your_answer == null ? "Not answered" : q?.options?.[r.your_answer]}</p>
              {!r.is_correct && <p>Correct answer: <strong>{q?.options?.[r.correct_answer]}</strong></p>}
              <p className="muted">{r.explanation}</p>
            </div>
          );
        })}

        <div className="actions">
          <button className="btn btn-primary" onClick={retake}>Retake test</button>
          <Link className="btn btn-ghost" to="/tests">All tests</Link>
          <Link className="btn btn-ghost" to="/analytics">See analytics</Link>
        </div>
      </>
    );
  }

  /* ---------- start screen ---------- */
  if (!started) {
    return (
      <>
        <Link to={`/videos/${id}`} className="back">← Back to notes</Link>
        <h1>Ready for the test?</h1>
        <div className="card">
          <p>{qs.length} multiple-choice questions. Your marks and weak topics are saved when you submit.</p>
          <label className="save-to" style={{ margin: "12px 0" }}>
            Time limit
            <select value={minutes} onChange={(e) => setMinutes(Number(e.target.value))}>
              {DURATIONS.map((d) => <option key={d} value={d}>{d} minutes</option>)}
              <option value={0}>No timer</option>
            </select>
          </label>
          <div className="actions">
            <button className="btn btn-primary" onClick={start}>Start test</button>
          </div>
        </div>
      </>
    );
  }

  /* ---------- running ---------- */
  const low = minutes > 0 && left <= 60;
  return (
    <>
      <div className="timer-bar">
        {minutes > 0 ? (
          <div>
            <span className={"timer" + (low ? " low" : "")} role="timer">{fmt(left)}</span>
            {low && <span className="muted"> Less than a minute left</span>}
          </div>
        ) : (
          <span className="muted">No timer</span>
        )}
        <span className="muted">{Object.keys(answers).length} / {qs.length} answered</span>
        <button className="btn btn-primary btn-sm" onClick={() => submit(false)} disabled={busy}>
          {busy ? "Scoring..." : "Submit"}
        </button>
      </div>
      <span className="sr-only" aria-live="assertive">
        {left === 60 ? "One minute left" : left === 10 ? "Ten seconds left" : ""}
      </span>

      {qs.map((q, i) => (
        <div className="card" key={q.id} role="radiogroup" aria-label={`Question ${i + 1}`}>
          <span className="chip">{q.topic}</span>
          <p className="q-text">{i + 1}. {q.question}</p>
          {q.options.map((o, idx) => (
            <label key={idx} className={"opt" + (answers[q.id] === idx ? " on" : "")}>
              <input type="radio" name={`q${q.id}`} checked={answers[q.id] === idx}
                     onChange={() => setAnswers({ ...answers, [q.id]: idx })} />
              <span>{o}</span>
            </label>
          ))}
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