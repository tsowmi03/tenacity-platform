// The real portal's store: Firestore in, backend calls out.
//
// Pages read `s` and call `act(action, message)` exactly as they do in the
// design preview. Here an action shows its change at once, runs its backend
// call, reads the changed collections again, and puts things back with the
// reason if the call fails.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Ctx, setRemotes } from "../store.jsx";
import { CAN } from "./capabilities";
import { remotes } from "./commands";
import { KEYS, load } from "./load";
import { setCalendar } from "./calendar";
import { shape } from "./shape";

setRemotes(remotes);

const KEPT = "tenacity.portal.kept.v1";
const readKept = () => { try { return JSON.parse(localStorage.getItem(KEPT)) || {}; } catch { return {}; } };
const STALE_MS = 90 * 1000;

/** What to tell the admin when a call fails. */
export function errorText(error) {
  const code = String(error?.code || "").replace(/^functions\//, "");
  const text = String(error?.message || "").trim();
  if (code === "permission-denied") return "You don't have permission to do that.";
  if (code === "unavailable" || code === "deadline-exceeded" || /network|offline|Failed to fetch/i.test(text)) return "No connection. Nothing was changed. Try again.";
  if (!text || /^internal$/i.test(text) || code === "internal") return "That didn't work, and nothing was changed. Try again.";
  return text.replace(/^validation failed: /i, "").replace(/^\w/, (c) => c.toUpperCase()).replace(/\.?$/, ".");
}

export function LiveStoreProvider({ me, onSignOut, children }) {
  const [raw, setRaw] = useState(null);
  const [failed, setFailed] = useState(null);
  const [kept, setKept] = useState(readKept);
  const [overlay, setOverlay] = useState(null);
  const [now, setNow] = useState(() => new Date());
  const [busy, setBusy] = useState(0);
  const [toasts, setToasts] = useState([]);
  const rawRef = useRef(null), loadedAt = useRef(0), chain = useRef(Promise.resolve()), pending = useRef(0), seq = useRef(0), sRef = useRef(null);

  const reload = useCallback(async (keys) => {
    const next = await load(keys, rawRef.current || {}, new Date());
    rawRef.current = next; loadedAt.current = Date.now();
    setRaw(next);
    return next;
  }, []);

  useEffect(() => { reload().catch((e) => setFailed(e)); }, [reload]);
  // Another admin may have changed something: read again when the tab comes back.
  useEffect(() => {
    const onFocus = () => { setNow(new Date()); if (!pending.current && rawRef.current && Date.now() - loadedAt.current > STALE_MS) reload().catch(() => {}); };
    const onShow = () => { if (document.visibilityState === "visible") onFocus(); };
    window.addEventListener("focus", onFocus); document.addEventListener("visibilitychange", onShow);
    const tick = setInterval(() => setNow(new Date()), 5 * 60 * 1000);
    return () => { window.removeEventListener("focus", onFocus); document.removeEventListener("visibilitychange", onShow); clearInterval(tick); };
  }, [reload]);
  useEffect(() => { try { localStorage.setItem(KEPT, JSON.stringify(kept)); } catch { /* private mode */ } }, [kept]);

  // The signed-in admin, with the first name the team knows them by.
  const who = useMemo(() => {
    const mine = raw && (raw.users || []).find((u) => u.id === me.uid);
    return { ...me, name: (mine && (mine.firstName || mine.displayName)) || me.email.split("@")[0] || "Admin" };
  }, [raw, me]);
  const whoRef = useRef(who);
  whoRef.current = who;
  const base = useMemo(() => {
    if (!raw) return null;
    const s = shape({ ...raw, ...kept, me: who, can: CAN }, now);
    setCalendar(s, who);
    return s;
  }, [raw, kept, who, now]);
  const s = overlay || base;
  sRef.current = s;

  const closeToast = useCallback((id) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const toast = useCallback((msg, undo, tone) => {
    const id = ++seq.current;
    setToasts([{ id, msg, undo, tone }]);
    setTimeout(() => closeToast(id), tone === "error" ? 12000 : 8000);
  }, [closeToast]);

  const act = useCallback((fn, msg) => {
    if (fn.local) { setKept((k) => fn.local(k)); if (msg) toast(msg); return; }
    if (!fn.remote) { toast("That isn't connected to the live system yet.", undefined, "error"); return; }
    const before = sRef.current;
    if (fn.optimistic !== false) { try { setOverlay(fn(before)); } catch { /* shown after the reload instead */ } }
    pending.current += 1; setBusy(pending.current);
    const run = chain.current.then(async () => {
      try {
        const out = await fn.remote({ s: before, raw: rawRef.current, me: whoRef.current });
        await reload(fn.touch ? [...new Set([...fn.touch, "audit"])] : KEYS).catch(() => {});
        const text = (out && out.msg) || msg;
        if (text) toast(text);
        return out || {};
      } catch (error) {
        console.error("[portal] action failed", error);
        await reload(fn.touch ? [...new Set([...fn.touch, "audit"])] : KEYS).catch(() => {});
        toast(errorText(error), undefined, "error");
      } finally {
        pending.current -= 1; setBusy(pending.current);
        if (!pending.current) setOverlay(null);
      }
      return null;
    });
    chain.current = run;
    return run;
  }, [reload, toast]);

  const refresh = useCallback(() => reload().then(() => toast("Up to date")).catch((e) => toast(errorText(e), undefined, "error")), [reload, toast]);
  const value = useMemo(() => ({ s, act, toast, toasts, closeToast, busy, refresh, reset: refresh, sample: false, me: who, signOut: onSignOut }), [s, act, toast, toasts, closeToast, busy, refresh, who, onSignOut]);

  if (failed) return <Splash title="The portal couldn't load" text={errorText(failed)} action={<button type="button" className="btn primary" onClick={() => { setFailed(null); reload().catch((e) => setFailed(e)); }}>Try again</button>} />;
  if (!s) return <Splash title="Tenacity" text="Loading the week…" busy />;
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function Splash({ title, text, action, busy }) {
  return (
    <div className="splash" role={busy ? "status" : "alert"} aria-live="polite">
      <div className="splash-card">
        <h1 className="h1">{title}</h1>
        <p className="muted">{text}</p>
        {action}
      </div>
    </div>
  );
}
