// Small UI kit for the redesign prototype (AWP-33).
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

const p = (d) => <path d={d} />;
const ICONS = {
  today: <>{p("M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z")}{p("M9 21v-7h6v7")}</>,
  userPlus: <>{p("M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2")}<circle cx="9" cy="7" r="4" />{p("M19 8v6M22 11h-6")}</>,
  users: <>{p("M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2")}<circle cx="9" cy="7" r="4" />{p("M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75")}</>,
  calendar: <><rect x="3" y="4" width="18" height="18" rx="3" />{p("M16 2v4M8 2v4M3 10h18")}</>,
  wallet: <>{p("M20 12V8H6a2 2 0 0 1 0-4h12v4")}{p("M4 6v12a2 2 0 0 0 2 2h14v-4")}{p("M18 12a2 2 0 0 0 0 4h4v-4z")}</>,
  roster: <><rect x="8" y="2" width="8" height="4" rx="1" />{p("M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2")}{p("m9 14 2 2 4-4")}</>,
  megaphone: <>{p("m3 11 18-5v12L3 14v-3z")}{p("M11.6 16.8a3 3 0 1 1-5.8-1.6")}</>,
  chart: <>{p("M3 3v18h18")}{p("m19 9-5 5-4-4-3 3")}</>,
  settings: p("M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"),
  search: <><circle cx="11" cy="11" r="8" />{p("m21 21-4.3-4.3")}</>,
  plus: p("M12 5v14M5 12h14"),
  check: p("M20 6 9 17l-5-5"),
  x: p("M18 6 6 18M6 6l12 12"),
  right: p("m9 18 6-6-6-6"),
  left: p("m15 18-6-6 6-6"),
  arrow: p("M5 12h14M12 5l7 7-7 7"),
  phone: p("M22 16.92v3a2 2 0 0 1-2.18 2 19.8 19.8 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"),
  mail: <><rect x="2" y="4" width="20" height="16" rx="3" />{p("m22 7-10 6L2 7")}</>,
  clock: <><circle cx="12" cy="12" r="10" />{p("M12 6v6l4 2")}</>,
  alert: <>{p("M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z")}{p("M12 9v4M12 17h.01")}</>,
  ticket: <>{p("M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2z")}{p("M13 5v2M13 17v2M13 11v2")}</>,
  send: <>{p("m22 2-7 20-4-9-9-4z")}{p("M22 2 11 13")}</>,
  sun: <><circle cx="12" cy="12" r="4" />{p("M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41")}</>,
  moon: p("M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9z"),
  zap: p("M13 2 3 14h9l-1 8 10-12h-9l1-8z"),
  menu: p("M4 6h16M4 12h16M4 18h16"),
  dollar: p("M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"),
  swap: p("M16 3l4 4-4 4M20 7H4M8 21l-4-4 4-4M4 17h16"),
  ban: <><circle cx="12" cy="12" r="10" />{p("m4.9 4.9 14.2 14.2")}</>,
  gift: <><rect x="3" y="8" width="18" height="4" rx="1" />{p("M12 8v13M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7")}{p("M7.5 8a2.5 2.5 0 0 1 0-5C11 3 12 8 12 8s1-5 4.5-5a2.5 2.5 0 0 1 0 5")}</>,
  download: p("M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"),
  history: <>{p("M3 12a9 9 0 1 0 3-6.7L3 8")}{p("M3 3v5h5M12 7v5l4 2")}</>,
  note: p("M4 4h16v12l-4 4H4zM16 20v-4h4"),
  seat: p("M6 19v-3M18 19v-3M5 16h14v-4a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2zM7 10V6a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v4"),
  minus: p("M5 12h14"),
  more: <><circle cx="5" cy="12" r="1.4" /><circle cx="12" cy="12" r="1.4" /><circle cx="19" cy="12" r="1.4" /></>,
  edit: <>{p("M12 20h9")}{p("M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z")}</>,
  trash: p("M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6"),
  file: <>{p("M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z")}{p("M14 2v6h6")}</>,
  archive: <><rect x="2" y="4" width="20" height="5" rx="1" />{p("M4 9v10a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1V9M10 13h4")}</>,
  up: p("m18 15-6-6-6 6"),
  down: p("m6 9 6 6 6-6"),
};

export function Icon({ name, size = 18, ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...rest}>
      {ICONS[name]}
    </svg>
  );
}

export function Btn({ tone = "", size = "", icon, children, className = "", ...rest }) {
  return (
    <button type="button" className={`btn ${tone} ${size} ${className}`} {...rest}>
      {icon && <Icon name={icon} size={15} />}
      {children}
    </button>
  );
}

// A text-only button for secondary actions in rows.
export const LinkBtn = ({ tone = "", children, ...rest }) => <button type="button" className={`link-btn ${tone}`} {...rest}>{children}</button>;

export function IconBtn({ icon, label, ...rest }) {
  return (
    <button type="button" className="icon-btn" aria-label={label} title={label} {...rest}>
      <Icon name={icon} size={16} />
    </button>
  );
}

// A small flat label. Colour is kept for things that need attention.
export const Status = ({ tone = "", children }) => <span className={`status ${tone}`}>{children}</span>;

// The quieter actions on a record (edit, archive, delete) sit behind one button.
export function Menu({ label = "More", items }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const off = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const items = () => [...ref.current.querySelectorAll("[role=menuitem]")];
    const onKey = (e) => {
      if (e.key === "Escape") { e.stopPropagation(); setOpen(false); ref.current.querySelector("button").focus(); }
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const els = items(), at = els.indexOf(document.activeElement);
        els[(at + (e.key === "ArrowDown" ? 1 : -1) + els.length) % els.length].focus();
      }
    };
    document.addEventListener("mousedown", off);
    ref.current.addEventListener("keydown", onKey);
    items()[0]?.focus();
    const node = ref.current;
    return () => { document.removeEventListener("mousedown", off); node.removeEventListener("keydown", onKey); };
  }, [open]);
  return (
    <span className="menu" ref={ref}>
      <button type="button" className="icon-btn" aria-label={label} title={label} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}><Icon name="more" size={18} /></button>
      {open && (
        <span className="menu-list" role="menu">
          {items.filter(Boolean).map((i) => (
            <button key={i.label} type="button" role="menuitem" className={i.danger ? "danger" : ""} onClick={() => { setOpen(false); i.run(); }}>
              {i.icon && <Icon name={i.icon} size={15} />}{i.label}
            </button>
          ))}
        </span>
      )}
    </span>
  );
}

export function Tabs({ value, onChange, options }) {
  const ref = useRef(null);
  // On a phone the tabs scroll sideways, so keep the open one in view.
  useEffect(() => {
    const strip = ref.current, on = strip && strip.querySelector(".on");
    if (on && strip.scrollWidth > strip.clientWidth) strip.scrollTo({ left: on.offsetLeft - strip.offsetLeft - 16 });
  }, [value]);
  return (
    <div className="tabs" role="tablist" ref={ref} onKeyDown={(e) => {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      const at = options.findIndex(([k]) => k === value), next = options[(at + (e.key === "ArrowRight" ? 1 : -1) + options.length) % options.length][0];
      onChange(next);
      requestAnimationFrame(() => ref.current?.querySelector(".on")?.focus());
    }}>
      {options.map(([k, label]) => <button key={k} type="button" role="tab" aria-selected={value === k} tabIndex={value === k ? 0 : -1} className={value === k ? "on" : ""} onClick={() => onChange(k)}>{label}</button>)}
    </div>
  );
}

// Pick any number from a short list, such as a student's subjects.
export const Picks = ({ value, onChange, options, label = (o) => o }) => (
  <div className="row wrap">
    {options.map((o) => {
      const on = value.includes(o);
      return <button key={o} type="button" aria-pressed={on} className={`btn sm ${on ? "primary" : ""}`} onClick={() => onChange(on ? value.filter((x) => x !== o) : [...value, o])}>{on && <Icon name="check" size={13} strokeWidth="3" />}{label(o)}</button>;
    })}
  </div>
);

// Initials on a flat colour, picked from the name so a family always looks the same.
// Choose one of a short list.
export const Pick1 = ({ value, onChange, options }) => (
  <div className="row wrap" style={{ gap: 8 }}>
    {options.map((o) => <button key={o} type="button" aria-pressed={value === o} className={`btn sm ${value === o ? "primary" : ""}`} onClick={() => onChange(o)}>{o}</button>)}
  </div>
);

export function Avatar({ name, size, one }) {
  const words = name.trim().split(/\s+/);
  const initials = (one ? name[0] : words.length > 1 ? words[0][0] + words[words.length - 1][0] : name.slice(0, 2)).toUpperCase();
  const n = [...name].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % 6;
  return <span className={`avatar a${n}`} style={size ? { "--sz": `${size}px` } : undefined} aria-hidden="true">{initials}</span>;
}

// The seats in a class: taken, one-off this week, away, or free. A class
// bigger than a dozen seats shows a count instead of a dot for each.
export function Seats({ taken = 0, oneOff = 0, away = 0, total = 4, size }) {
  const kinds = [...Array(taken).fill("on"), ...Array(oneOff).fill("oneoff"), ...Array(away).fill("away")];
  const label = `${taken + oneOff} of ${total} seats taken${away ? `, ${away} away` : ""}`;
  if (Math.max(total, kinds.length) > 12) return <span className="seats-count" role="img" aria-label={label}>{taken + oneOff} of {total}{away ? ` · ${away} away` : ""}</span>;
  return (
    <span className="seats" style={size ? { "--sz": `${size}px` } : undefined} role="img" aria-label={label}>
      {Array.from({ length: Math.max(total, kinds.length) }, (_, i) => <i key={i} className={kinds[i] || ""} />)}
    </span>
  );
}
export const Pips = Seats;

export const Tick = ({ size = 14 }) => <span className="tick"><Icon name="check" size={size} strokeWidth="3" /></span>;

export function Seg({ value, onChange, options }) {
  return (
    <div className="seg" role="tablist">
      {options.map((o) => (
        <button key={o.value} type="button" role="tab" aria-selected={value === o.value} className={value === o.value ? "on" : ""} onClick={() => onChange(o.value)}>
          {o.label}
          {o.count != null && <span className="muted">{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

const layers = [];
function Overlay({ kind = "", onClose, children }) {
  const ref = useRef(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    // Escape closes only the layer on top, so a dialog over a drawer leaves the drawer open.
    const me = {};
    layers.push(me);
    const onKey = (e) => e.key === "Escape" && layers[layers.length - 1] === me && close.current();
    const before = document.activeElement;
    const box = ref.current;
    const canFocus = () => [...box.querySelectorAll("a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])")].filter((el) => el.offsetParent !== null);
    // Tab stays inside the dialog, and focus goes back to where it was on close.
    const onTab = (e) => {
      if (e.key !== "Tab" || layers[layers.length - 1] !== me) return;
      const els = canFocus();
      if (!els.length) return;
      const first = els[0], last = els[els.length - 1];
      if (e.shiftKey && (document.activeElement === first || !box.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (document.activeElement === last || !box.contains(document.activeElement))) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("keydown", onTab);
    (box.querySelector("input:not([type=checkbox]), textarea, select, button.primary") || canFocus()[0])?.focus();
    return () => { document.removeEventListener("keydown", onKey); document.removeEventListener("keydown", onTab); layers.splice(layers.indexOf(me), 1); if (before && before.focus && document.contains(before)) before.focus(); };
  }, []);
  return createPortal(
    <div className={`backdrop ${kind}`} onMouseDown={(e) => e.target === e.currentTarget && onClose()} ref={ref}>
      {children}
    </div>,
    document.body,
  );
}

export function Modal({ title, sub, onClose, children, foot, wide }) {
  return (
    <Overlay onClose={onClose}>
      <div className={`modal ${wide ? "wide" : ""}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          <div>
            <div className="h2">{title}</div>
            {sub && <div className="muted tiny">{sub}</div>}
          </div>
          <IconBtn icon="x" label="Close" onClick={onClose} />
        </div>
        <div className="modal-body">{children}</div>
        <div className="modal-foot">{foot}</div>
      </div>
    </Overlay>
  );
}

export function Drawer({ label, onClose, children }) {
  return (
    <Overlay kind="right" onClose={onClose}>
      <aside className="drawer" role="dialog" aria-modal="true" aria-label={label}>{children}</aside>
    </Overlay>
  );
}

export function PaletteShell({ onClose, children }) {
  return <Overlay kind="top" onClose={onClose}>{children}</Overlay>;
}

export const Empty = ({ title, good, children }) => (
  <div className="empty">{good && <Tick size={22} />}<b>{title}</b><span>{children}</span></div>
);

/** Save rows as a spreadsheet file (CSV) on the admin's computer. */
export function downloadCsv(name, rows) {
  const text = rows.map((r) => r.map((x) => `"${String(x ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url; a.download = `${name}.csv`; a.click();
  URL.revokeObjectURL(url);
}
export const money = (n) => "$" + Math.round(n).toLocaleString("en-AU");
