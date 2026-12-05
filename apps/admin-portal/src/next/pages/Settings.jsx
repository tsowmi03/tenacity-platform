import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { A, CAL, DAYS, WEEK, dayMonth, health, isoDay, staffClasses, useStore } from "../store.jsx";
import { useConfirm } from "../dialogs.jsx";
import { Avatar, Btn, Empty, Icon, LinkBtn, Menu, Modal, Seg, Status, Tabs, downloadCsv } from "../ui.jsx";

function TermModal({ term, onClose }) {
  const { act } = useStore();
  const [v, setV] = useState(term);
  const set = (patch) => setV({ ...v, ...patch });
  return (
    <Modal title={`Edit Term ${term.n}, ${term.year}`} sub="Dates and weeks decide which rolls exist and what reports cover" onClose={onClose} foot={<><Btn onClick={onClose}>Cancel</Btn><Btn tone="primary" onClick={() => { act(A.saveTerm({ ...v, weeks: Number(v.weeks) }), "Term saved"); onClose(); }}>Save</Btn></>}>
      <div className="row" style={{ alignItems: "flex-start" }}>
        {v.startDate ? <label className="field grow">First day<input className="input" type="date" value={v.startDate} onChange={(e) => set({ startDate: e.target.value })} /></label> : <label className="field grow">First day<input className="input" value={v.start} onChange={(e) => set({ start: e.target.value })} /></label>}
        {v.endDate ? <label className="field grow">Last day<input className="input" type="date" value={v.endDate} onChange={(e) => set({ endDate: e.target.value })} /></label> : <label className="field grow">Last day<input className="input" value={v.end} onChange={(e) => set({ end: e.target.value })} /></label>}
        <label className="field" style={{ flex: "0 0 90px" }}>Weeks<input className="input" type="number" min="1" max="12" value={v.weeks} onChange={(e) => set({ weeks: e.target.value })} /></label>
      </div>
      {CAL.sample && <div className="field">Status<div><Seg value={v.status} onChange={(x) => set({ status: x })} options={["Upcoming", "Active", "Completed"].map((k) => ({ value: k, label: k }))} /></div></div>}
      {term.rolls && <div className="note warn">Rolls already exist for this term. {CAL.sample ? "If you change the dates or weeks, remake the rolls afterwards." : "Changing the dates does not move rolls already made. Check the term's rolls afterwards."}</div>}
    </Modal>
  );
}

const addDays = (day, n) => { const d = new Date(`${day}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

// A year of terms: a first day and a number of weeks each. A term ends on the Friday of its last week.
function AddTermsModal({ year, onClose }) {
  const { act } = useStore();
  const [rows, setRows] = useState([1, 2, 3, 4].map((n) => ({ n, start: "", weeks: n === 4 ? 8 : 10 })));
  const set = (i, patch) => setRows(rows.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  const terms = rows.filter((r) => r.start && Number(r.weeks) > 0).map((r) => ({ n: r.n, startDate: r.start, endDate: addDays(r.start, Number(r.weeks) * 7 - 3), weeks: Number(r.weeks) }));
  const overlap = terms.some((t, i) => i > 0 && t.startDate <= terms[i - 1].endDate);
  const otherYear = terms.some((t) => !t.startDate.startsWith(String(year)));
  return (
    <Modal title={`Terms for ${year}`} sub="Give each term its first day and how many weeks it runs" onClose={onClose}
      foot={<><Btn onClick={onClose}>Cancel</Btn><Btn tone="primary" disabled={!terms.length || overlap || otherYear} onClick={() => { act(A.addTerms(year, terms), `${terms.length} ${terms.length === 1 ? "term" : "terms"} created for ${year}`); onClose(); }}>{terms.length ? `Create ${terms.length === 1 ? "the term" : `${terms.length} terms`}` : "Create the terms"}</Btn></>}>
      {rows.map((r, i) => {
        const t = terms.find((x) => x.n === r.n);
        return (
          <div key={r.n} className="row wrap" style={{ alignItems: "flex-end" }}>
            <span style={{ flex: "0 0 64px", fontWeight: 700, paddingBottom: 10 }}>Term {r.n}</span>
            <label className="field grow">First day<input className="input" type="date" value={r.start} onChange={(e) => set(i, { start: e.target.value })} /></label>
            <label className="field" style={{ flex: "0 0 84px" }}>Weeks<input className="input" type="number" min="1" max="20" value={r.weeks} onChange={(e) => set(i, { weeks: e.target.value })} /></label>
            <span className="muted tiny" style={{ flex: "0 0 130px", paddingBottom: 12 }}>{t ? `Ends ${dayMonth(t.endDate)}` : "Not set"}</span>
          </div>
        );
      })}
      {overlap && <div className="note warn">A term starts before the one before it ends.</div>}
      {otherYear && !overlap && <div className="note warn">Every term needs to start in {year}.</div>}
      <p className="muted tiny">Leave a term empty to add it later. {CAL.sample ? "" : "Every class gets its rolls for the new terms straight away. "}Dates can be changed afterwards.</p>
    </Modal>
  );
}

function Terms() {
  const { s, act } = useStore();
  const [edit, setEdit] = useState(null);
  const [adding, setAdding] = useState(false);
  const years = [...new Set(s.terms.map((t) => t.year))].sort((a, b) => b - a);
  const next = years.length ? Math.max(...years) + 1 : CAL.year;
  return (
    <div className="stack">
      {years.map((y) => (
        <section key={y}>
          <div className="section-head"><h2 className="h2">{y}</h2></div>
          <div className="card">
            {s.terms.filter((t) => t.year === y).map((t) => (
              <div key={t.id} className="li wrap">
                <span style={{ flex: "0 0 80px", fontWeight: 700 }}>Term {t.n}</span>
                <span className="grow muted">{t.start} to {t.end}, {t.weeks} weeks</span>
                {t.status === "Active" ? <Status tone="amber">{CAL.inTerm && !CAL.nextWeek && WEEK ? `Now, week ${WEEK}` : "Now"}</Status> : <span className="muted tiny">{t.status}</span>}
                <span style={{ flex: "0 0 150px", textAlign: "right" }}>{t.rolls ? <span className="muted tiny">Rolls made</span> : <LinkBtn onClick={() => act(A.createRolls(t.id), `Rolls created for Term ${t.n}`)}>Make the rolls</LinkBtn>}</span>
                <Menu items={[{ label: "Edit dates and weeks", icon: "edit", run: () => setEdit(t) }, t.rolls && t.status !== "Completed" && { label: CAL.sample ? "Remake the rolls" : "Add any missing rolls", icon: "history", run: () => act(A.createRolls(t.id), CAL.sample ? `Rolls remade for Term ${t.n}` : `Rolls checked for Term ${t.n}`) }]} />
              </div>
            ))}
          </div>
        </section>
      ))}
      <div className="row between wrap">
        <p className="muted tiny" style={{ maxWidth: 560 }}>Tenacity sets its own dates, usually 8 to 10 weeks a term. Making the rolls gives every class a roll for each week, with everyone enrolled already on it. Classes on public holidays usually still run.</p>
        <Btn icon="plus" tone={CAL.inTerm ? "" : "primary"} onClick={() => setAdding(true)}>Add terms for {next}</Btn>
      </div>
      {adding && <AddTermsModal year={next} onClose={() => setAdding(false)} />}
      {edit && <TermModal term={edit} onClose={() => setEdit(null)} />}
    </div>
  );
}

function PersonModal({ person, onClose }) {
  const { act } = useStore();
  const [v, setV] = useState(person || { name: "", role: "Tutor", rate: 50, phone: "", email: "", admin: false, days: [] });
  const days = v.days || [];
  const set = (patch) => setV({ ...v, ...patch });
  const ok = v.name.trim() && v.email.trim();
  return (
    <Modal title={person ? `Edit ${person.name}` : "Add to the team"} sub={person ? "" : "They get an email to set a password"} onClose={onClose} foot={<><Btn onClick={onClose}>Cancel</Btn><Btn tone="primary" disabled={!ok} onClick={() => { act(A.saveStaff({ ...v, id: person ? person.id : v.name.trim().toLowerCase().replace(/[^a-z]/g, ""), name: v.name.trim(), rate: Number(v.rate) }), person ? "Saved" : `${v.name.trim()} added`); onClose(); }}>{person ? "Save" : "Add and email a login"}</Btn></>}>
      <label className="field">Name<input className="input" value={v.name} onChange={(e) => set({ name: e.target.value })} /></label>
      <div className="row" style={{ alignItems: "flex-start" }}>
        <label className="field grow">Phone<input className="input" value={v.phone} onChange={(e) => set({ phone: e.target.value })} /></label>
        <label className="field grow">Email<input className="input" type="email" value={v.email} onChange={(e) => set({ email: e.target.value })} disabled={!!person} /></label>
      </div>
      <div className="field">Role<div><Seg value={v.role} onChange={(role) => set({ role, rate: role === "Head Tutor" ? 70 : 50 })} options={["Head Tutor", "Tutor"].map((k) => ({ value: k, label: k }))} /></div><span className="muted tiny" style={{ fontWeight: 400 }}>Head Tutors are paid $70 an hour and Tutors $50.</span></div>
      <div className="field">Days they can work
        <div className="row wrap" style={{ gap: 8 }}>{DAYS.map((d) => { const on = days.includes(d.k); return <button key={d.k} type="button" aria-pressed={on} className={`btn sm ${on ? "primary" : ""}`} onClick={() => set({ days: on ? days.filter((x) => x !== d.k) : [...days, d.k] })}>{d.long}</button>; })}</div>
        <span className="muted tiny" style={{ fontWeight: 400 }}>Used to suggest who can cover when someone is away.{CAL.sample ? " Tutors can change this in the app." : ""}</span>
      </div>
      {(CAL.sample || !person) && <label className="row" style={{ cursor: "pointer" }}><input type="checkbox" className="check" checked={!!v.admin} onChange={(e) => set({ admin: e.target.checked })} />Admin: can sign in to this portal</label>}
    </Modal>
  );
}

function Team() {
  const { s, act, me } = useStore();
  const [edit, setEdit] = useState(null);
  const [ask, asking] = useConfirm();
  const hours = staffClasses(s);
  const mine = (t) => !CAL.sample && me && (t.id === me.uid || t.email === me.email);
  return (
    <div className="stack-sm">
      <div className="row between"><span className="muted">Tutors and admins. Parents and students are under <Link to="/families">Families</Link>.</span><Btn tone="primary" icon="plus" onClick={() => setEdit("new")}>Add a person</Btn></div>
      <section className="card">
        {Object.values(s.staff).map((t) => (
          <div key={t.id} className="li wrap">
            <Avatar one name={t.name} />
            <span style={{ flex: "1 1 160px" }}><b style={{ fontWeight: 700 }}>{t.name}</b>{t.admin && <span className="muted tiny"> · Admin</span>}<div className="muted tiny">{[t.phone, t.email].filter(Boolean).join(" · ")}</div></span>
            <span className="muted" style={{ flex: "0 0 150px" }}>{t.role}, ${t.rate} an hour<span className="tiny" style={{ display: "block" }}>{(t.days || []).length ? DAYS.filter((d) => t.days.includes(d.k)).map((d) => d.short).join(", ") : "No days set"}</span></span>
            <span className="muted" style={{ flex: "0 0 150px" }}><Link to="/roster">{hours[t.id] || 0} classes this week</Link></span>
            <LinkBtn onClick={() => setEdit(t)}>Edit</LinkBtn>
            {!mine(t) && <Menu items={[{ label: `Delete ${t.name}`, icon: "trash", danger: true, run: () => ask({ title: `Delete ${t.name}?`, text: `Their login is deleted, so they can no longer sign in. They come off ${hours[t.id] ? `their ${hours[t.id]} ${hours[t.id] === 1 ? "class" : "classes"} and ` : ""}every future roll, so put another tutor on those classes. Past rolls keep their name. This can't be undone.`, confirm: `Delete ${t.name}`, onConfirm: () => act(A.removeStaff(t.id), `${t.name} deleted`) }) }]} />}
          </div>
        ))}
      </section>
      {edit && <PersonModal person={edit === "new" ? null : edit} onClose={() => setEdit(null)} />}
      {asking}
    </div>
  );
}

// Is everything that runs by itself still running?
function Health() {
  const { s } = useStore();
  const list = health(s);
  const bad = list.filter((h) => !h.ok);
  return (
    <div className="stack-sm" style={{ maxWidth: 820 }}>
      <div className={`note ${bad.length ? "warn" : ""}`}>{bad.length ? `${bad.length} ${bad.length === 1 ? "thing needs" : "things need"} a look. The rest is working.` : "Everything checked here is working."}</div>
      <section className="card">
        {[...bad, ...list.filter((h) => h.ok)].map((h) => (
          <div key={h.id} className="li wrap">
            <span className={`dot ${h.ok ? "ok" : "bad"}`} aria-hidden="true"><Icon name={h.ok ? "check" : "alert"} size={13} strokeWidth="2.6" /></span>
            <div className="grow"><span style={{ fontWeight: 700 }}>{h.name}</span><div className={h.ok ? "muted" : ""}>{h.text}.</div></div>
            {h.go && <Link className="btn sm" to={h.go}>{h.label}</Link>}
          </div>
        ))}
      </section>
      <p className="muted tiny">These are the checks the portal can make from its own records, as of when this page loaded.</p>
    </div>
  );
}

const ROLES = { admin: "Admin", tutor: "Tutor", parent: "Parent" };
// What an entry recorded, a line for each thing.
const Recorded = ({ rows, text }) => (rows && rows.length ? <span>{rows.map(([k, v], i) => <span key={i} style={{ display: "block" }}>{k ? `${k}: ` : ""}{v}</span>)}</span> : <span>{text || "Nothing recorded"}</span>);

// Everything admins, tutors and families have changed, back to the first entry.
function Activity() {
  const { s, more, sample } = useStore();
  const [q, setQ] = useState("");
  const [who, setWho] = useState("");
  const [area, setArea] = useState("");
  const [minor, setMinor] = useState(false);
  const [open, setOpen] = useState(null);
  const [busy, setBusy] = useState(false);
  const team = [...new Set(s.activity.filter((a) => sample || a.role === "admin" || a.role === "tutor").map((a) => a.who))].sort();
  const areas = [...new Set(s.activity.map((a) => a.area).filter(Boolean))].sort();
  const needle = q.trim().toLowerCase();
  const list = s.activity.filter((a) => (minor || !a.minor) && (!area || a.area === area) && (!who || (who.startsWith("role:") ? a.role === who.slice(5) : a.who === who))
    && (!needle || [a.text, a.who, a.email, a.record].join(" ").toLowerCase().includes(needle)));
  const oldest = s.activity[s.activity.length - 1];
  const whole = sample || s.activityEnd || !more;
  const older = (pages) => { setBusy(true); Promise.resolve(more.activity(pages)).finally(() => setBusy(false)); };
  const csv = () => downloadCsv("activity-log", [["When", "Who", "Email", "Role", "What happened", "Area", "Record", "Before", "After"], ...list.map((a) => [a.at || a.when, a.who, a.email, ROLES[a.role] || a.role, a.text, a.area, a.record, a.before, a.after])]);
  return (
    <div className="stack-sm">
      <div className="row wrap">
        <input className="input" style={{ width: 260 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search what happened" aria-label="Search activity" />
        <select className="input" style={{ width: 170 }} value={who} onChange={(e) => setWho(e.target.value)} aria-label="Who">
          <option value="">Everyone</option>
          {!sample && <><option value="role:admin">Admins</option><option value="role:tutor">Tutors</option><option value="role:parent">Families</option></>}
          {team.map((p) => <option key={p}>{p}</option>)}
        </select>
        {areas.length > 1 && <select className="input" style={{ width: 150 }} value={area} onChange={(e) => setArea(e.target.value)} aria-label="Part of the business"><option value="">Everything</option>{areas.map((x) => <option key={x}>{x}</option>)}</select>}
        {!sample && <label className="row tiny" style={{ gap: 6, cursor: "pointer" }}><input type="checkbox" className="check" checked={minor} onChange={(e) => setMinor(e.target.checked)} />Reports and PDFs opened, terms accepted</label>}
        <span className="grow" />
        <Btn size="sm" icon="download" disabled={!list.length} onClick={csv}>Download</Btn>
      </div>
      <section className="card">
        {list.length === 0 && <Empty title="Nothing matches">{whole ? "Try a different word or person." : "Nothing in what has been read so far. Show older entries to look further back."}</Empty>}
        {list.map((a) => (
          <div key={a.id}>
            <button type="button" className="li click" style={{ alignItems: "flex-start" }} onClick={() => setOpen(open === a.id ? null : a.id)} aria-expanded={open === a.id}>
              <span className="muted tiny" style={{ flex: "0 0 72px", paddingTop: 2 }}>{a.when}</span>
              <span style={{ flex: "0 0 120px", fontWeight: 600 }}>{a.who}</span>
              <span className="grow">{a.text}</span>
            </button>
            {open === a.id && (
              <div className="pad" style={{ background: "var(--surface-2)", borderTop: "1px solid var(--line)" }}>
                <div className="kv">
                  {a.at && <><span>When</span><span>{a.at}</span></>}
                  {(a.email || a.role) && <><span>Who</span><span>{[a.who, a.email, ROLES[a.role] || a.role].filter(Boolean).join(" · ")}</span></>}
                  {a.record && <><span>Record</span><span>{a.record}</span></>}
                  <span>Before</span><Recorded rows={a.was} text={a.before} />
                  <span>After</span><Recorded rows={a.now} text={a.after} />
                  {a.more && a.more.length > 0 && <><span>Details</span><Recorded rows={a.more} /></>}
                  {a.familyId && s.families[a.familyId] && <><span>Family</span><Link to={`/families/${a.familyId}`}>{s.families[a.familyId].name} family</Link></>}
                  {a.action && <><span>Entry</span><span className="muted tiny">{a.action} · {a.id}</span></>}
                </div>
              </div>
            )}
          </div>
        ))}
        <div className="card-foot">
          <span className="muted tiny">{sample ? `${list.length} entries. Every change by an admin or a family is kept.` : `${list.length} of the ${s.activity.length} entries read so far${oldest && oldest.atIso ? `, back to ${dayMonth(isoDay(oldest.atIso))} ${isoDay(oldest.atIso).slice(0, 4)}` : ""}. ${whole ? "That is the whole log." : "Search and filters cover only these."}`}</span>
          {!whole && <span className="row"><Btn size="sm" disabled={busy} onClick={() => older(1)}>{busy ? "Reading…" : "Show older entries"}</Btn><LinkBtn disabled={busy} onClick={() => older(50)}>Read the whole log</LinkBtn></span>}
        </div>
      </section>
    </div>
  );
}

export default function Settings({ theme, setTheme }) {
  const { s, reset, sample, refresh, signOut, me } = useStore();
  const [params] = useSearchParams();
  const [tab, setTab] = useState(params.get("tab") || "terms");
  const bad = s.can.health ? health(s).filter((h) => !h.ok).length : 0;
  return (
    <div className="page">
      <div className="page-head"><h1 className="h1">Settings</h1></div>
      <Tabs value={tab} onChange={setTab} options={[["terms", "Terms"], ["team", "Team"], s.can.health && ["health", bad ? `Health (${bad})` : "Health"], ["activity", "Activity log"], ["prototype", sample ? "This prototype" : "This portal"]].filter(Boolean)} />
      {tab === "terms" && <Terms />}
      {tab === "team" && <Team />}
      {tab === "health" && s.can.health && <Health />}
      {tab === "activity" && <Activity />}
      {tab === "prototype" && (
        <div className="card" style={{ maxWidth: 640 }}>
          <div className="li"><span className="grow">Look<br /><span className="muted tiny">Saved on this computer.</span></span><Seg value={theme} onChange={setTheme} options={[{ value: "light", label: "Light" }, { value: "dark", label: "Dark" }]} /></div>
          {sample && <div className="li"><span className="grow">Sample data<br /><span className="muted tiny">Made-up families. Nothing is saved or sent.</span></span><Btn onClick={reset}>Reset</Btn></div>}
          {!sample && <div className="li"><span className="grow">Fresh data<br /><span className="muted tiny">The portal reads again when you come back to this tab. Use this if another admin has just changed something.</span></span><Btn onClick={refresh}>Read again</Btn></div>}
          {!sample && <div className="li"><span className="grow">The classic portal<br /><span className="muted tiny">The portal this one replaced. Nothing needs it any more; it is kept as a way back.</span></span><a className="btn" href="/classic/">Open it</a></div>}
          {!sample && <div className="li"><span className="grow">Signed in as {me ? me.email : ""}</span><Btn onClick={signOut}>Sign out</Btn></div>}
        </div>
      )}
    </div>
  );
}
