// App shell for the redesign prototype (AWP-33): sidebar, search, toasts, routes.
import { useEffect, useMemo, useState } from "react";
import { NavLink, Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { CAL, classLabel, fullName, useStore, yearText } from "./store.jsx";
import { tasksFor } from "./tasks.js";
import { Avatar, Drawer, Icon, IconBtn, PaletteShell, Tick, money } from "./ui.jsx";
import Today from "./pages/Today.jsx";
import NewFamilies from "./pages/NewFamilies.jsx";
import { Families, Family } from "./pages/Families.jsx";
import Classes from "./pages/Classes.jsx";
import Money from "./pages/Money.jsx";
import Roster from "./pages/Roster.jsx";
import Announcements from "./pages/Announcements.jsx";
import Reports from "./pages/Reports.jsx";
import Settings from "./pages/Settings.jsx";

const NAV = [
  { to: "/today", label: "Today", icon: "today" },
  { to: "/new", label: "New families", icon: "userPlus" },
  { to: "/families", label: "Families", icon: "users" },
  { to: "/classes", label: "Classes", icon: "calendar" },
  { to: "/money", label: "Money", icon: "wallet" },
  { to: "/roster", label: "Roster and pay", icon: "roster" },
];
const NAV_2 = [
  { to: "/announcements", label: "Announcements", icon: "megaphone" },
  { to: "/reports", label: "Reports", icon: "chart" },
  { to: "/settings", label: "Settings", icon: "settings" },
];

export function useTheme() {
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme || "light");
  const set = (t) => {
    document.documentElement.dataset.theme = t;
    try { localStorage.setItem("tn-theme", t); } catch (e) { /* private mode */ }
    setTheme(t);
  };
  return [theme, set];
}

function Palette({ onClose }) {
  const { s } = useStore();
  const go = useNavigate();
  const [q, setQ] = useState("");
  const [at, setAt] = useState(0);
  const items = useMemo(() => {
    const all = [
      ...[...NAV, ...NAV_2].map((n) => ({ icon: n.icon, title: n.label, sub: "Page", to: n.to })),
      ...Object.values(s.families).map((f) => ({ icon: "users", title: `${f.name} family`, sub: [f.parent, f.phone].filter(Boolean).join(" · "), to: `/families/${f.id}`, find: f.email })),
      ...Object.values(s.students).map((st) => ({ icon: "users", title: fullName(st), sub: `${yearText(st.year)} ${st.subjects.join(" and ")} · ${s.classes.filter((c) => c.enrolled.includes(st.id)).map(classLabel).join(", ") || "no classes"}`, to: `/families/${st.familyId}` })),
      ...s.invoices.filter((i) => i.status === "unpaid" || i.status === "overdue").map((i) => ({ icon: "dollar", title: `Invoice ${i.no}, ${money(i.amount)}`, sub: `${s.families[i.familyId].name} family · ${i.status}`, to: "/money" })),
      ...s.classes.map((c) => ({ icon: "calendar", title: classLabel(c), sub: `${c.enrolled.length} of ${c.cap} enrolled`, to: `/classes?c=${c.id}` })),
      ...s.queue.filter((x) => ["new", "called", "trial"].includes(x.status)).map((x) => ({ icon: "userPlus", title: x.carer, sub: `${x.kind === "lead" ? "Enquiry" : "Enrolment form"} · ${yearText(x.year)}`, to: `/new/${x.id}` })),
    ];
    const needle = q.trim().toLowerCase();
    if (!needle) return all.slice(0, 9);
    return all.filter((i) => (i.title + i.sub + (i.find || "")).toLowerCase().includes(needle)).slice(0, 12);
  }, [q, s]);
  const pick = (i) => { if (i) { go(i.to); onClose(); } };
  const onKey = (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setAt((a) => Math.min(a + 1, items.length - 1)); }
    if (e.key === "ArrowUp") { e.preventDefault(); setAt((a) => Math.max(a - 1, 0)); }
    if (e.key === "Enter") pick(items[at]);
  };
  return (
    <PaletteShell onClose={onClose}>
      <div className="palette" role="dialog" aria-label="Search">
        <div style={{ position: "relative" }}>
          <span className="muted" style={{ position: "absolute", left: 16, top: 16 }}><Icon name="search" /></span>
          <input value={q} onChange={(e) => { setQ(e.target.value); setAt(0); }} onKeyDown={onKey} placeholder="Search families, students, invoices, classes" aria-label="Search" />
        </div>
        <div className="pal-list">
          {items.length === 0 && <div className="empty">Nothing matches “{q}”.</div>}
          {items.map((i, n) => (
            <button key={i.title + i.to + n} type="button" className={`pal-item ${n === at ? "on" : ""}`} onMouseEnter={() => setAt(n)} onClick={() => pick(i)}>
              <Icon name={i.icon} size={16} />
              <span className="grow">{i.title}</span>
              <span className="muted tiny">{i.sub}</span>
            </button>
          ))}
        </div>
      </div>
    </PaletteShell>
  );
}

function Toaster() {
  const { toasts, closeToast } = useStore();
  return (
    <div className="toasts" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div className={`toast ${t.tone === "error" ? "error" : ""}`} key={t.id} role={t.tone === "error" ? "alert" : undefined}>
          {t.tone === "error" ? <span className="tick"><Icon name="alert" size={13} /></span> : <Tick size={12} />}
          <span>{t.msg}</span>
          {t.undo && <button type="button" onClick={() => { t.undo(); closeToast(t.id); }}>Undo</button>}
          {t.tone === "error" && <button type="button" onClick={() => closeToast(t.id)}>Dismiss</button>}
        </div>
      ))}
    </div>
  );
}

export default function App() {
  const { s, sample, busy, signOut } = useStore();
  const [theme, setTheme] = useTheme();
  const [search, setSearch] = useState(false);
  const loc = useLocation();
  const counts = {
    "/today": tasksFor(s).length,
    "/new": s.queue.filter((q) => q.status === "new" || q.status === "called").length,
    "/money": s.invoices.filter((i) => i.status === "overdue").length,
  };

  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setSearch((v) => !v); }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  const [more, setMore] = useState(false);
  // Each page names itself in the browser tab and takes focus, so a screen reader announces the move.
  useEffect(() => {
    const main = document.querySelector(".main");
    main?.scrollTo(0, 0);
    setMore(false);
    const page = [...NAV, ...NAV_2].find((n) => loc.pathname.startsWith(n.to));
    document.title = `${page ? page.label : "Admin"} · Tenacity`;
    const h1 = main?.querySelector("h1");
    if (h1 && document.activeElement === document.body) { h1.tabIndex = -1; h1.focus({ preventScroll: true }); }
  }, [loc.pathname]);

  const link = (n) => (
    <NavLink key={n.to} to={n.to} className={({ isActive }) => `${isActive ? "active" : ""} ${n.to === "/today" ? "hot" : ""}`}>
      <Icon name={n.icon} size={17} />
      {n.label}
      {counts[n.to] > 0 && <span className="count" aria-label={`${counts[n.to]} to do`}>{counts[n.to]}</span>}
    </NavLink>
  );

  return (
    <div className="app">
      <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); const m = document.getElementById("main"); m.focus(); }}>Skip to the page</a>
      <aside className="side">
        <div className="brand"><img src="/favicon.png" alt="" />Tenacity<small>Admin</small></div>
        <button type="button" className="side-search" onClick={() => setSearch(true)}>
          <Icon name="search" size={16} /><span>Search</span><span className="kbd">⌘K</span>
        </button>
        <nav className="nav" aria-label="Main">
          {NAV.map(link)}
          <div className="nav-sep" />
          {NAV_2.map(link)}
        </nav>
        <div className="side-foot">
          <Avatar one name={CAL.me} size={30} />
          <div aria-live="polite"><b>{CAL.me}</b>{sample ? "Sample data" : busy ? "Saving…" : "All changes saved"}</div>
          <IconBtn icon={theme === "dark" ? "sun" : "moon"} label={theme === "dark" ? "Switch to light" : "Switch to dark"} onClick={() => setTheme(theme === "dark" ? "light" : "dark")} />
        </div>
      </aside>

      <main className="main" id="main" tabIndex={-1}>
        <div className="mobile-bar"><div className="brand"><img src="/favicon.png" alt="" />Tenacity</div><IconBtn icon="search" label="Search" onClick={() => setSearch(true)} /></div>
        <Routes>
          <Route path="/today" element={<Today />} />
          <Route path="/new" element={<NewFamilies />} />
          <Route path="/new/:id" element={<NewFamilies />} />
          <Route path="/families" element={<Families />} />
          <Route path="/families/:id" element={<Family />} />
          <Route path="/classes" element={<Classes />} />
          <Route path="/money" element={<Money />} />
          <Route path="/roster" element={<Roster />} />
          <Route path="/announcements" element={<Announcements />} />
          <Route path="/reports" element={<Reports />} />
          <Route path="/activity" element={<Navigate to="/settings" replace />} />
          <Route path="/settings" element={<Settings theme={theme} setTheme={setTheme} />} />
          <Route path="*" element={<Navigate to="/today" replace />} />
        </Routes>
      </main>

      <nav className="tabbar" aria-label="Main">
        {[NAV[0], NAV[1], NAV[2], NAV[3]].map((n) => (
          <NavLink key={n.to} to={n.to}><Icon name={n.icon} size={19} />{n.label.split(" ")[0]}{counts[n.to] > 0 && <span className="count" aria-label={`${counts[n.to]} to do`}>{counts[n.to]}</span>}</NavLink>
        ))}
        <button type="button" className={[NAV[4], NAV[5], ...NAV_2].some((n) => loc.pathname.startsWith(n.to)) ? "active" : ""} aria-haspopup="dialog" aria-expanded={more} onClick={() => setMore(true)}><Icon name="more" size={19} />More</button>
      </nav>
      {more && (
        <Drawer label="More pages" onClose={() => setMore(false)}>
          <div className="drawer-head"><div className="h2">More</div><IconBtn icon="x" label="Close" onClick={() => setMore(false)} /></div>
          <nav className="more-nav" aria-label="More pages">
            {[NAV[4], NAV[5], ...NAV_2].map((n) => (
              <NavLink key={n.to} to={n.to} onClick={() => setMore(false)}><Icon name={n.icon} size={18} />{n.label}{counts[n.to] > 0 && <span className="count">{counts[n.to]}</span>}</NavLink>
            ))}
            <button type="button" onClick={() => setTheme(theme === "dark" ? "light" : "dark")}><Icon name={theme === "dark" ? "sun" : "moon"} size={18} />{theme === "dark" ? "Switch to light" : "Switch to dark"}</button>
            {!sample && signOut && <button type="button" onClick={signOut}><Icon name="right" size={18} />Sign out</button>}
          </nav>
        </Drawer>
      )}
      {search && <Palette onClose={() => setSearch(false)} />}
      <Toaster />
    </div>
  );
}
