// The real portal: sign-in, then the redesigned app on live data.
import { useEffect, useMemo, useState } from "react";
import { BrowserRouter, Navigate, Route, Routes, useParams } from "react-router-dom";
import { AuthProvider, useAuth } from "../../AuthProvider";
import { firebaseInitError } from "../../firebaseConfig";
import { applyUpdate, onNeedRefresh } from "../../pwa";
import App from "../App.jsx";
import "../styles.css";
import { LiveStoreProvider, Splash } from "./LiveStore.jsx";

try { document.documentElement.dataset.theme = localStorage.getItem("tn-theme") || "light"; } catch { /* private mode */ }

function Login() {
  const { login, accessError } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { document.title = "Sign in · Tenacity"; }, []);
  const submit = async (e) => {
    e.preventDefault();
    setError(""); setBusy(true);
    try { await login(email.trim(), password); }
    catch (err) {
      const code = String(err?.code || "");
      setError(/invalid-credential|wrong-password|user-not-found|invalid-email/.test(code) ? "That email and password don't match." : /too-many-requests/.test(code) ? "Too many tries. Wait a few minutes, then try again." : /network/.test(code) ? "No connection. Try again." : err?.message || "Couldn't sign in. Try again.");
    } finally { setBusy(false); }
  };
  const shown = error || accessError;
  return (
    <div className="splash">
      <form className="splash-card login" onSubmit={submit} noValidate>
        <div className="brand"><img src="/favicon.png" alt="" />Tenacity<small>Admin</small></div>
        <h1 className="h1">Sign in</h1>
        {shown && <div className="note warn" role="alert">{shown}</div>}
        <label className="field"><span>Email</span><input className="input" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus /></label>
        <label className="field"><span>Password</span><input className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></label>
        <button type="submit" className="btn primary" disabled={busy || !email.trim() || !password}>{busy ? "Signing in…" : "Sign in"}</button>
        <a className="muted tiny" href="/reset_password.html">Forgot your password?</a>
      </form>
    </div>
  );
}

/** Tells the admin a newer build is ready, without reloading a half-filled form. */
function UpdateBar() {
  const [ready, setReady] = useState(false);
  useEffect(() => onNeedRefresh(() => setReady(true)), []);
  if (!ready) return null;
  return <div className="update-bar" role="status"><span>A newer version of the portal is ready.</span><button type="button" className="btn sm" onClick={applyUpdate}>Reload</button></div>;
}

// Links saved from the portal this one replaced still land somewhere sensible.
const OLD = [["/enrolments", "/new"], ["/leads", "/new"], ["/referrals", "/new?tab=referrals"], ["/year-11-interest", "/new?tab=y11"], ["/people", "/families"], ["/invoices", "/money"], ["/terms", "/settings"], ["/audit", "/settings?tab=activity"], ["/parent-feedback", "/reports?tab=feedback"], ["/weekly-update", "/announcements"], ["/xero-backfill", "/money"], ["/login", "/today"]];
function OldEnrolment() { const { enrolmentId } = useParams(); return <Navigate to={`/new/${enrolmentId}`} replace />; }

function Gate() {
  const { user, isAdmin, loading, logout } = useAuth();
  const me = useMemo(() => (user ? { uid: user.uid, email: user.email || "" } : null), [user]);
  if (firebaseInitError) return <Splash title="The portal isn't set up" text="Firebase is not configured for this build." />;
  if (loading) return <Splash title="Tenacity" text="Checking who you are…" busy />;
  if (!user || !isAdmin) return <Login />;
  return (
    <LiveStoreProvider me={me} onSignOut={logout}>
      <Routes>
        <Route path="/enrolments/:enrolmentId" element={<OldEnrolment />} />
        {OLD.map(([from, to]) => <Route key={from} path={`${from}/*`} element={<Navigate to={to} replace />} />)}
        <Route path="*" element={<App />} />
      </Routes>
    </LiveStoreProvider>
  );
}

export default function LiveApp() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <UpdateBar />
        <Gate />
      </BrowserRouter>
    </AuthProvider>
  );
}
