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
import { xeroStatus } from "../../backend/portalApi";
import { KEYS, keepOlderAudit, load, olderAudit, termRolls } from "./load";
import { setCalendar } from "./calendar";
import { shape } from "./shape";

setRemotes(remotes);

const KEPT = "tenacity.portal.kept.v1";
const readKept = () => { try { return JSON.parse(localStorage.getItem(KEPT)) || {}; } catch { return {}; } };
const STALE_MS = 90 * 1000;
const NO_EXTRA = { auditOlder: [], auditEnd: false, oldRolls: {} };

/** What to tell the admin when a call fails. */
export function errorText(error) {
  // A save that went part of the way says exactly what went through.
  if (error && error.partial) return String(error.message).replace(/\.?$/, ".");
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
  // Read only when an admin asks: older pages of the activity log, and the
  // rolls of terms that are over. Kept apart from `raw`, which every read replaces.
  const [extra, setExtra] = useState(NO_EXTRA);
  const extraRef = useRef(NO_EXTRA);
  const addExtra = useCallback((patch) => { extraRef.current = { ...extraRef.current, ...patch }; setExtra(extraRef.current); }, []);
  const rawRef = useRef(null), loadedAt = useRef(0), chain = useRef(Promise.resolve()), pending = useRef(0), seq = useRef(0), sRef = useRef(null);

  const reload = useCallback(async (keys) => {
    const before = rawRef.current;
    const next = await load(keys, before || {}, new Date());
    rawRef.current = next; loadedAt.current = Date.now();
    setRaw(next);
    const held = extraRef.current;
    if (before && held.auditOlder.length && next.audit !== before.audit) {
      const older = keepOlderAudit(before.audit || [], next.audit || [], held.auditOlder);
      addExtra(older ? { auditOlder: older } : { auditOlder: [], auditEnd: false });
    }
    // A roll from an older term may be the thing that was just changed.
    const pairs = Object.entries(held.oldRolls).flatMap(([classId, byTerm]) => Object.keys(byTerm).map((termId) => [classId, termId]));
    if (pairs.length && (!keys || keys.includes("attendance"))) {
      const lists = await Promise.all(pairs.map(([classId, termId]) => termRolls(classId, termId).catch(() => null)));
      const oldRolls = {};
      pairs.forEach(([classId, termId], i) => { oldRolls[classId] = { ...(oldRolls[classId] || {}), [termId]: lists[i] || extraRef.current.oldRolls[classId][termId] }; });
      addExtra({ oldRolls });
    }
    return next;
  }, [addExtra]);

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
    const s = shape({ ...raw, ...kept, ...extra, me: who, can: CAN }, now);
    setCalendar(s, who);
    return s;
  }, [raw, kept, extra, who, now]);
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
        if (text) toast(text, undefined, out && out.tone);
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

  const more = useMemo(() => ({
    /** The next pages of the activity log, further back, until it runs out. */
    activity: async (pages = 1) => {
      try {
        for (let i = 0; i < pages && !extraRef.current.auditEnd; i += 1) {
          const { rows, end } = await olderAudit([...((rawRef.current && rawRef.current.audit) || []), ...extraRef.current.auditOlder]);
          addExtra({ auditOlder: [...extraRef.current.auditOlder, ...rows], auditEnd: end });
        }
      } catch (error) { toast(errorText(error), undefined, "error"); }
    },
    /** One class's rolls for a term that is over. False if they could not be read. */
    rolls: async (classId, termId) => {
      try {
        const docs = await termRolls(classId, termId);
        addExtra({ oldRolls: { ...extraRef.current.oldRolls, [classId]: { ...(extraRef.current.oldRolls[classId] || {}), [termId]: docs } } });
        return true;
      } catch (error) { toast(errorText(error), undefined, "error"); return false; }
    },
    /** Whether Xero is still connected. `unknown` if the check itself failed. */
    xero: async () => {
      try { return await xeroStatus(); } catch { return { state: "unknown" }; }
    },
  }), [addExtra, toast]);

  const refresh = useCallback(() => reload().then(() => toast("Up to date")).catch((e) => toast(errorText(e), undefined, "error")), [reload, toast]);
  const value = useMemo(() => ({ s, act, toast, toasts, closeToast, busy, refresh, more, reset: refresh, sample: false, me: who, signOut: onSignOut }), [s, act, toast, toasts, closeToast, busy, refresh, more, who, onSignOut]);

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
