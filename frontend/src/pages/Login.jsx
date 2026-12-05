import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
} from "firebase/auth";
import { auth, googleProvider } from "../firebase";
import "./Login.css";

const Mark = () => (
  <svg width="30" height="30" viewBox="0 0 32 32" fill="none" aria-hidden="true">
    <path d="M4 26 16 6l12 20" stroke="#06d6a0" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    <path d="m10.5 26 5.5-9.5L21.5 26" stroke="#06d6a0" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" opacity="0.55" />
  </svg>
);

const Check = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="m5 12.5 4.5 4.5L19 7.5" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const GoogleG = () => (
  <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z" />
    <path fill="#FBBC05" d="M10.5 28.7a14.5 14.5 0 0 1 0-9.4l-7.9-6.1a24 24 0 0 0 0 21.6l7.9-6.1z" />
    <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.9 2.3-8.4 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z" />
  </svg>
);

export default function Login() {
  const nav = useNavigate();
  const [mode, setMode] = useState("login"); // "login" | "signup"
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function run(fn) {
    setError("");
    setBusy(true);
    try {
      await fn();
      nav("/");
    } catch (e) {
      setError(e.code?.replace("auth/", "").replaceAll("-", " ") || "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  const google = () => run(() => signInWithPopup(auth, googleProvider));

  const emailSubmit = (e) => {
    e.preventDefault();
    run(async () => {
      if (mode === "signup") {
        const cred = await createUserWithEmailAndPassword(auth, email, password);
        if (name) await updateProfile(cred.user, { displayName: name });
      } else {
        await signInWithEmailAndPassword(auth, email, password);
      }
    });
  };

  const isLogin = mode === "login";

  return (
    <div className="auth">
      <aside className="auth-art">
        <div className="auth-glow" aria-hidden="true" />
        <div className="auth-brand"><Mark /> Zenith</div>

        <div className="auth-pitch">
          <h2>Study smarter,<br />not longer.</h2>
          <p>Turn any YouTube lesson into notes and a test, then let Zenith find what to revise next.</p>
          <ul>
            <li><Check /> Notes and questions from any YouTube link</li>
            <li><Check /> Tests with instant marks and review</li>
            <li><Check /> A study plan built around your weak topics</li>
          </ul>
        </div>

        <small>Your notes, marks and plans stay private to your account.</small>
      </aside>

      <main className="auth-main">
        <div className="auth-card">
          <div className="auth-brand auth-brand--mobile"><Mark /> Zenith</div>

          <h1>{isLogin ? "Log in" : "Create account"}</h1>
          <p className="auth-sub">
            {isLogin ? "Welcome back. Let's pick up where you left off." : "Start studying with a plan that adapts to you."}
          </p>

          <button type="button" className="btn-google" onClick={google} disabled={busy}>
            <GoogleG /> Continue with Google
          </button>

          <div className="auth-divider">or use email</div>

          <form className="auth-form" onSubmit={emailSubmit}>
            {!isLogin && (
              <input aria-label="Name" placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} />
            )}
            <input aria-label="Email" type="email" placeholder="Email" value={email}
                   onChange={(e) => setEmail(e.target.value)} required />
            <input aria-label="Password" type="password" placeholder="Password (min 6 characters)" value={password}
                   onChange={(e) => setPassword(e.target.value)} minLength={6} required />
            <button className="btn-primary" disabled={busy}>
              {busy ? "Please wait..." : isLogin ? "Let's start!" : "Create account"}
            </button>
          </form>

          {error && <p className="auth-error" role="alert">{error}</p>}

          <p className="auth-switch">
            {isLogin ? "Don't have an account? " : "Already have an account? "}
            <button type="button" onClick={() => setMode(isLogin ? "signup" : "login")}>
              {isLogin ? "Sign up" : "Log in"}
            </button>
          </p>
        </div>
      </main>
    </div>
  );
}