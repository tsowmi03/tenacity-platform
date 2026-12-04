import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { A, CAL, CLOSE_REASONS, DAYS, FUNNEL, LEAVE_REASONS, SUBJECTS, WEEK, YEARS, attending, classesOf, fullName, isoDay, slot, tutorNames, useStore, wk } from "../store.jsx";
import { Btn, Empty, LinkBtn, Seg, Status, Tabs, downloadCsv, money } from "../ui.jsx";

function Bars({ data, fmt = (v) => v }) {
  const max = Math.max(1, ...data.map((d) => d.v));
  return (
    <div className="bars">
      {data.map((d) => <div key={d.k}><span style={{ color: "var(--text)", fontWeight: 600 }}>{fmt(d.v)}</span><i style={{ height: `${(d.v / max) * 78}%` }} />{d.k}</div>)}
    </div>
  );
}
const Meter = ({ label, value, max, text, tone }) => (
  <div className="row"><span style={{ flex: "0 0 150px", fontWeight: 500 }}>{label}</span><div className="meter grow"><i style={{ width: `${Math.min(100, (value / (max || 1)) * 100)}%`, background: tone }} /></div><span className="muted" style={{ flex: "0 0 70px", textAlign: "right" }}>{text}</span></div>
);
const Fact = ({ label, value, sub, tone = "" }) => <div className="fact"><div className="label">{label}</div><div className={`num ${tone}`}>{value}</div>{sub && <div className="muted tiny">{sub}</div>}</div>;
const None = ({ children = "Nothing recorded yet." }) => <span className="muted">{children}</span>;
const sum = (list) => list.reduce((n, i) => n + i.amount, 0);
const tally = (list) => Object.entries(list.filter(Boolean).reduce((m, k) => ({ ...m, [k]: (m[k] || 0) + 1 }), {})).sort((a, b) => b[1] - a[1]);
const isOpen = (i) => i.status === "unpaid" || i.status === "overdue";
const pctOf = (n, of) => (of ? `${Math.round((n / of) * 100)}%` : "0%");
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const famName = (s, id) => (s.families[id] ? `${s.families[id].name} family` : "Former family");

// The rolls already held this term, flat. Sample data has none: it carries each student's last weeks instead.
const heldRolls = (s) => (s.rolls ? s.classes.flatMap((c) => (s.rolls[c.id] || []).map((r) => ({ ...r, c }))) : null);
const cameTo = (r) => r.people.filter((p) => p.here).length;
// Which term a date falls in: the one running then, or the next to start.
const termOf = (s, iso) => { const day = isoDay(iso); return [...s.terms].filter((t) => t.endDate).sort((a, b) => a.endDate.localeCompare(b.endDate)).find((t) => day <= t.endDate) || null; };

function attendanceRate(s) {
  const rolls = heldRolls(s);
  if (rolls) { const live = rolls.filter((r) => !r.cancelled); const all = live.reduce((n, r) => n + r.people.filter((p) => !p.oneOff).length, 0); return all ? Math.round((live.reduce((n, r) => n + r.people.filter((p) => p.here && !p.oneOff).length, 0) / all) * 100) : null; }
  const lessons = Object.values(s.students).flatMap((st) => st.att);
  return lessons.length ? Math.round((lessons.filter(Boolean).length / lessons.length) * 100) : null;
}
// Invoiced in each term, oldest first, the last five that have an invoice.
function byTerm(s) {
  const real = s.invoices.filter((i) => i.status !== "draft" && i.term);
  const order = (t) => { const m = /Term (\d) (\d{4})/.exec(t); return m ? Number(m[2]) * 10 + Number(m[1]) : 0; };
  return [...new Set(real.map((i) => i.term))].sort((a, b) => order(a) - order(b)).slice(-5).map((t) => ({ k: t.replace(/Term (\d) \d\d(\d\d)/, "T$1 $2"), term: t, v: sum(real.filter((i) => i.term === t)) }));
}
const heardOf = (q) => String(q.heard || "").split(":")[0].trim();

function Overview({ s }) {
  const core = s.classes.filter((c) => !c.y11);
  const seats = core.reduce((n, c) => n + c.enrolled.length, 0), cap = core.reduce((n, c) => n + c.cap, 0);
  const all = Object.values(s.students);
  const inClass = all.filter((st) => classesOf(s, st.id).length).length;
  const rate = attendanceRate(s);
  const invoiced = sum(s.invoices.filter((i) => i.term === CAL.moneyTerm));
  const rolls = heldRolls(s);
  const weeks = rolls ? [...new Set(rolls.filter((r) => !r.cancelled && r.week).map((r) => r.week))].sort((a, b) => a - b).map((w) => ({ k: `Wk ${w}`, v: rolls.filter((r) => r.week === w && !r.cancelled).reduce((n, r) => n + cameTo(r), 0) })) : [];
  const terms = byTerm(s);
  const sources = CAL.sample ? [["Word of mouth", 14], ["Church community", 9], ["MarksPlus", 6], ["Website", 5]] : tally(s.queue.map(heardOf));
  return (
    <>
      <section className="card facts" style={{ marginBottom: 28 }}>
        <Fact label="Students" value={all.length} sub={CAL.sample ? "4 more than last term" : `${inClass} in a class`} />
        <Fact label="Seats filled" value={pctOf(seats, cap)} sub={`${seats} of ${cap}`} />
        <Fact label="Attendance" value={rate === null ? "No rolls yet" : `${rate}%`} sub={CAL.sample ? "Last eight weeks" : CAL.moneyTerm} />
        <Fact label="Invoiced" value={money(invoiced)} sub={`${money(sum(s.invoices.filter(isOpen)))} still owed`} />
      </section>
      <div className="grid-2">
        {CAL.sample
          ? <section className="card pad stack-sm"><h2 className="h2">Seats taken each term</h2><Bars data={[{ k: "T1 26", v: 38 }, { k: "T2 26", v: 42 }, { k: "T3 26", v: 47 }, { k: "T4 26", v: 51 }, { k: "T1 27", v: seats }]} /></section>
          : <section className="card pad stack-sm"><h2 className="h2">Students who came each week</h2>{weeks.length ? <Bars data={weeks} /> : <None>No rolls held yet in {CAL.moneyTerm || "this term"}.</None>}</section>}
        <section className="card pad stack-sm"><h2 className="h2">Invoiced each term</h2>
          {CAL.sample ? <Bars fmt={(v) => `$${Math.round(v / 1000)}k`} data={[{ k: "T1 26", v: 25800 }, { k: "T2 26", v: 28600 }, { k: "T3 26", v: 31900 }, { k: "T4 26", v: 34700 }, { k: "T1 27", v: invoiced }]} />
            : terms.length ? <Bars fmt={(v) => (v >= 1000 ? `$${(v / 1000).toFixed(1)}k` : money(v))} data={terms} /> : <None>No invoices yet.</None>}
        </section>
        <section className="card pad stack-sm">
          <h2 className="h2">How full each day is</h2>
          {DAYS.map((d) => { const day = s.classes.filter((c) => c.day === d.k); const n = day.reduce((m, c) => m + c.enrolled.length, 0), of = day.reduce((m, c) => m + c.cap, 0); return of ? <Meter key={d.k} label={d.long} value={n} max={of} text={`${n} of ${of}`} /> : null; })}
        </section>
        <section className="card pad stack-sm">
          <div className="row between wrap"><h2 className="h2">Where families come from</h2>{!CAL.sample && <span className="muted tiny">Their answer on the enrolment form</span>}</div>
          {sources.length === 0 && <None>No enrolment form has an answer yet.</None>}
          {sources.map(([k, v]) => <Meter key={k} label={k} value={v} max={sources[0][1]} text={v} />)}
        </section>
      </div>
    </>
  );
}

// Group invoices by the term or month of the date chosen. Sample invoices carry no dates, only a term.
function incomeRows(s, basis, group) {
  const real = s.invoices.filter((i) => i.status !== "draft");
  const at = (i) => (basis === "paid" ? i.paidIso : basis === "due" ? i.dueIso : i.createdIso);
  const keyOf = (i) => {
    if (CAL.sample) return basis === "paid" && i.status !== "paid" ? null : { g: group === "term" ? i.term : i.term.includes("2026") ? "October 2026" : "February 2027", o: i.term.includes("2026") ? 0 : 1 };
    const iso = at(i);
    if (!iso) return null;
    const day = isoDay(iso);
    if (group === "month") return { g: `${MONTHS[Number(day.slice(5, 7)) - 1]} ${day.slice(0, 4)}`, o: day.slice(0, 7) };
    const t = termOf(s, iso);
    return t ? { g: `Term ${t.n} ${t.year}`, o: t.endDate } : { g: "After the last term", o: "9999" };
  };
  const groups = {};
  real.forEach((i) => { const k = keyOf(i); if (!k) return; (groups[k.g] = groups[k.g] || { g: k.g, o: k.o, list: [] }).list.push(i); });
  return Object.values(groups).sort((a, b) => (a.o < b.o ? 1 : -1)).map(({ g, list }) => ({ g, n: list.length, invoiced: sum(list), paid: sum(list.filter((i) => i.status === "paid")), unpaid: sum(list.filter(isOpen)) }));
}

function Income({ s, basis, setBasis, group, setGroup }) {
  const rows = incomeRows(s, basis, group);
  const tot = (k) => rows.reduce((n, r) => n + r[k], 0);
  const col = { flex: "0 0 100px", textAlign: "right" };
  return (
    <div className="stack-sm">
      <div className="row wrap">
        <div className="field">Count by<Seg value={basis} onChange={setBasis} options={[{ value: "invoiced", label: "Date invoiced" }, { value: "due", label: "Date due" }, { value: "paid", label: "Date paid" }]} /></div>
        <div className="field">Group by<Seg value={group} onChange={setGroup} options={[{ value: "term", label: "Term" }, { value: "month", label: "Month" }]} /></div>
      </div>
      <section className="card">
        <div className="li th"><span className="grow">{group === "term" ? "Term" : "Month"}</span><span style={{ flex: "0 0 80px", textAlign: "right" }}>Invoices</span><span style={col}>Invoiced</span><span style={col}>Paid</span><span style={col}>Unpaid</span></div>
        {rows.length === 0 && <Empty title="No invoices to show">{basis === "paid" ? "No invoice has been paid yet." : "No invoices yet."}</Empty>}
        {rows.map((r) => <div key={r.g} className="li"><span className="grow" style={{ fontWeight: 600 }}>{r.g}</span><span className="muted" style={{ flex: "0 0 80px", textAlign: "right" }}>{r.n}</span><span style={col}>{money(r.invoiced)}</span><span style={col}>{money(r.paid)}</span><span className={r.unpaid ? "red" : "muted"} style={col}>{money(r.unpaid)}</span></div>)}
        {rows.length > 0 && <div className="li"><span className="grow" style={{ fontWeight: 700 }}>Total</span><span style={{ ...col, fontWeight: 700 }}>{money(tot("invoiced"))}</span><span style={{ ...col, fontWeight: 700 }}>{money(tot("paid"))}</span><span style={{ ...col, fontWeight: 700 }}>{money(tot("unpaid"))}</span></div>}
      </section>
      {basis === "paid" && <span className="muted tiny">Only paid invoices are counted, in the {group} they were paid.</span>}
    </div>
  );
}

const openInvoices = (s) => s.invoices.filter(isOpen).sort((a, b) => (b.days || 0) - (a.days || 0));
function Owing({ s }) {
  const open = openInvoices(s);
  const buckets = [["Not due yet", (i) => !i.days], ["1 to 7 days late", (i) => i.days >= 1 && i.days <= 7], ["8 to 30 days late", (i) => i.days >= 8 && i.days <= 30], ["More than 30 days late", (i) => i.days > 30]];
  const total = sum(open) || 1;
  const late = open.filter((i) => i.days);
  return (
    <div className="stack">
      <section className="card facts">
        <Fact label="Owed in total" value={money(sum(open))} sub={`${open.length} ${open.length === 1 ? "invoice" : "invoices"}`} />
        <Fact label="Overdue" value={money(sum(late))} tone={late.length ? "red" : ""} sub={late.length ? `${late.length} ${late.length === 1 ? "invoice" : "invoices"}` : ""} />
        <Fact label="Not in Xero" value={open.filter((i) => i.xero !== "synced").length} sub="Fix under Money, Xero" />
        {CAL.sample ? <Fact label="Paid by card, still unpaid here" value="0" sub="Stripe and the portal agree" /> : <Fact label="Longest overdue" value={late.length ? `${late[0].days} days` : "None"} sub={late.length ? famName(s, late[0].familyId) : ""} />}
      </section>
      <div className="grid-2">
        <section className="card pad stack-sm"><h2 className="h2">How late</h2>{buckets.map(([k, fn]) => <Meter key={k} label={k} value={sum(open.filter(fn))} max={total} text={money(sum(open.filter(fn)))} tone={k === "Not due yet" ? "var(--accent)" : "var(--red)"} />)}</section>
        <section>
          <div className="section-head"><h2 className="h2">Who owes</h2></div>
          <div className="card">
            {open.length === 0 && <Empty good title="Nobody owes anything">Every invoice is paid.</Empty>}
            {open.map((i) => <div key={i.id} className="li"><span className="grow"><Link to={`/families/${i.familyId}`}>{famName(s, i.familyId)}</Link><span className="muted tiny"> · invoice {i.no}</span></span><span className="muted">{i.days ? `${i.days} days late` : i.due ? `due ${i.due}` : "no due date"}</span><span style={{ flex: "0 0 80px", textAlign: "right", fontWeight: 700 }}>{money(i.amount)}</span></div>)}
          </div>
        </section>
      </div>
    </div>
  );
}

// What each class, tutor and student did over the rolls held so far.
function attendanceStats(s) {
  const rolls = heldRolls(s);
  const low = Object.values(s.students).filter((st) => st.att && st.att.length && st.att.filter((x) => !x).length >= 2);
  if (!rolls) {
    const n = WEEK - 1, came = (st) => st.att.slice(-n).filter(Boolean).length;
    const perClass = s.classes.map((c) => ({ c, held: n, came: c.enrolled.reduce((m, id) => m + came(s.students[id]), 0) }));
    return {
      low, held: s.classes.length * n, cancelled: s.classes.filter((c) => wk(s, c.id).cancelled).length, total: perClass.reduce((m, x) => m + x.came, 0), perClass,
      perTutor: Object.values(s.staff).map((t) => { const mine = s.classes.filter((c) => c.tutors.includes(t.id)); return { t, sessions: mine.length * n, came: mine.reduce((m, c) => m + c.enrolled.length, 0) * n }; }),
    };
  }
  const ran = rolls.filter((r) => !r.cancelled);
  const tutorsOf = (r) => (r.tutors && r.tutors.length ? r.tutors : r.c.tutors);
  return {
    low, held: ran.length, cancelled: rolls.length - ran.length, total: ran.reduce((n, r) => n + cameTo(r), 0),
    perClass: s.classes.map((c) => { const mine = ran.filter((r) => r.c.id === c.id); return { c, held: mine.length, came: mine.reduce((n, r) => n + cameTo(r), 0) }; }),
    perTutor: Object.values(s.staff).map((t) => { const mine = ran.filter((r) => tutorsOf(r).includes(t.id)); return { t, sessions: mine.length, came: mine.reduce((n, r) => n + cameTo(r), 0) }; }).filter((x) => x.sessions || s.classes.some((c) => c.tutors.includes(x.t.id))),
  };
}
const per = (n, of) => (of ? (n / of).toFixed(1) : "0");

function Attendance({ s }) {
  const [by, setBy] = useState("class");
  const a = attendanceStats(s);
  const span = CAL.sample ? `Weeks 1 to ${WEEK - 1}` : CAL.moneyTerm || "This term";
  return (
    <div className="stack">
      <section className="card facts">
        <Fact label="Sessions held" value={a.held} sub={span} />
        <Fact label="Cancelled" value={a.cancelled} sub={CAL.sample ? "This week" : span} />
        <Fact label="Attendances" value={a.total} />
        <Fact label="A session, on average" value={per(a.total, a.held)} sub="students" />
      </section>
      <div><Seg value={by} onChange={setBy} options={[{ value: "class", label: "By class" }, { value: "tutor", label: "By tutor" }, { value: "student", label: "Students missing lessons", count: a.low.length }]} /></div>
      <section className="card">
        {by === "class" && <><div className="li th"><span className="grow">Class</span><span className="hide-sm" style={{ flex: "1 1 160px" }}>Tutors</span><span style={{ flex: "0 0 70px", textAlign: "right" }}>Held</span><span style={{ flex: "0 0 110px", textAlign: "right" }}>Came, on average</span></div>
          {a.perClass.map(({ c, held, came }) => <div key={c.id} className="li"><span className="grow"><Link to={`/classes?c=${c.id}`}>{slot(c)}</Link></span><span className="hide-sm muted" style={{ flex: "1 1 160px" }}>{tutorNames(s, c)}</span><span className="muted" style={{ flex: "0 0 70px", textAlign: "right" }}>{held}</span><span style={{ flex: "0 0 110px", textAlign: "right", fontWeight: 600 }}>{held ? `${per(came, held)} of ${c.cap}` : "No rolls"}</span></div>)}</>}
        {by === "tutor" && <><div className="li th"><span className="grow">Tutor</span><span style={{ flex: "0 0 100px", textAlign: "right" }}>Sessions</span><span style={{ flex: "0 0 140px", textAlign: "right" }}>Students a session</span></div>
          {a.perTutor.length === 0 && <div className="li muted">No tutor has taken a session yet.</div>}
          {a.perTutor.map(({ t, sessions, came }) => <div key={t.id} className="li"><span className="grow" style={{ fontWeight: 600 }}>{t.name}<span className="muted" style={{ fontWeight: 400 }}> · {t.role}</span></span><span className="muted" style={{ flex: "0 0 100px", textAlign: "right" }}>{sessions}</span><span style={{ flex: "0 0 140px", textAlign: "right" }}>{per(came, sessions)}</span></div>)}</>}
        {by === "student" && <>{a.low.length === 0 && <Empty good title="Nobody is missing lessons">{CAL.sample ? "No student missed two or more of their last eight." : "No student has missed two or more lessons this term."}</Empty>}
          {a.low.map((st) => <div key={st.id} className="li"><span className="grow"><Link to={`/families/${st.familyId}`}>{fullName(st)}</Link>{st.year ? <span className="muted tiny"> · Year {st.year}</span> : null}</span><span className="muted">missed {st.att.filter((x) => !x).length} of the last {st.att.length}</span></div>)}</>}
      </section>
    </div>
  );
}

function Utilisation({ s }) {
  const pct = (c) => (c.cap ? c.enrolled.length / c.cap : 0);
  const avg = s.classes.length ? s.classes.reduce((n, c) => n + pct(c), 0) / s.classes.length : 0;
  const free = s.classes.reduce((n, c) => n + Math.max(0, c.cap - c.enrolled.length), 0);
  return (
    <div className="stack">
      <section className="card facts">
        <Fact label="Seats filled, on average" value={`${Math.round(avg * 100)}%`} />
        <Fact label="Classes at 80% or more" value={s.classes.filter((c) => pct(c) >= 0.8).length} sub={`of ${s.classes.length}`} />
        <Fact label="Classes under half full" value={s.classes.filter((c) => pct(c) < 0.5).length} tone={s.classes.some((c) => pct(c) < 0.5) ? "amber" : ""} />
        {CAL.inTerm ? <Fact label={CAL.nextWeek ? "Coming next week" : "Coming this week"} value={s.classes.reduce((n, c) => n + attending(s, c), 0)} sub="with one-offs, less absences" /> : <Fact label="Free seats" value={free} sub="across every class" />}
      </section>
      <section className="card pad stack-sm">
        {s.classes.length === 0 && <None>No classes yet.</None>}
        {[...s.classes].sort((a, b) => pct(a) - pct(b)).map((c) => <Meter key={c.id} label={<Link to={`/classes?c=${c.id}`}>{slot(c)}</Link>} value={c.enrolled.length} max={c.cap} text={`${c.enrolled.length} of ${c.cap}`} tone={pct(c) < 0.5 ? "var(--accent)" : undefined} />)}
      </section>
    </div>
  );
}

const takes = (st, subject) => (st.subjects || []).some((x) => String(x).toLowerCase() === subject.toLowerCase());
function Students({ s }) {
  const all = Object.values(s.students);
  const none = all.filter((st) => classesOf(s, st.id).length === 0);
  const bySubject = [["Maths only", (st) => takes(st, "Maths") && !takes(st, "English")], ["English only", (st) => takes(st, "English") && !takes(st, "Maths")], ["Maths and English", (st) => takes(st, "Maths") && takes(st, "English")]];
  const years = [...new Set([...YEARS, ...all.map((st) => st.year).filter(Boolean)])].sort((a, b) => a - b);
  const noYear = all.filter((st) => !st.year).length;
  const biggest = Math.max(1, ...years.map((y) => all.filter((st) => st.year === y).length));
  const suburbs = tally(Object.values(s.families).map((f) => f.suburb)), schools = tally(all.map((st) => st.school));
  const reasons = LEAVE_REASONS.map((r) => [r, s.left.filter((x) => x.reason === r).length]).filter((x) => x[1]).sort((a, b) => b[1] - a[1]);
  return (
    <div className="stack">
      <section className="card facts">
        <Fact label="Students" value={all.length} />
        <Fact label="In a class" value={all.length - none.length} />
        <Fact label="Not in a class" value={none.length} tone={none.length ? "amber" : ""} />
        <Fact label="Two hours a week" value={all.filter((st) => classesOf(s, st.id).length > 1).length} />
      </section>
      <div className="grid-2">
        <section className="card pad stack-sm"><h2 className="h2">By school year</h2>{years.map((y) => { const n = all.filter((st) => st.year === y).length; return <Meter key={y} label={`Year ${y}`} value={n} max={biggest} text={n} />; })}{noYear > 0 && <Meter label="Year not set" value={noYear} max={biggest} text={noYear} />}</section>
        <section className="card pad stack-sm"><h2 className="h2">By subject</h2>{bySubject.map(([k, fn]) => { const n = all.filter(fn).length; return <Meter key={k} label={k} value={n} max={all.length} text={n} />; })}
          {none.length > 0 && <><div className="label" style={{ marginTop: 8 }}>Not in a class</div>{none.map((st) => <Link key={st.id} to={`/families/${st.familyId}`}>{fullName(st)}</Link>)}</>}
        </section>
        <section className="card pad stack-sm"><h2 className="h2">Where families live</h2>{suburbs.length === 0 && <None>No suburb is recorded for any family yet.</None>}{suburbs.map(([k, n]) => <Meter key={k} label={k} value={n} max={suburbs[0][1]} text={n} />)}</section>
        <section className="card pad stack-sm"><h2 className="h2">Which schools</h2>{schools.length === 0 && <None>No school is recorded for any student yet.</None>}{schools.map(([k, n]) => <Meter key={k} label={k} value={n} max={schools[0][1]} text={n} />)}</section>
        <section className="card pad stack-sm" style={{ gridColumn: "1 / -1" }}>
          <div className="row between wrap"><h2 className="h2">Why students left</h2><span className="muted tiny">{s.left.length} {CAL.sample ? "since Term 3 2026" : "recorded"}. The reason is picked when a student is removed from a class.</span></div>
          {reasons.length === 0 && <None>No reason recorded yet.</None>}
          {reasons.map(([k, n]) => <Meter key={k} label={k} value={n} max={s.left.length} text={n} />)}
        </section>
      </div>
    </div>
  );
}

// How each answer to "how did you hear about us" turned out.
const enrolledQ = (q) => q.status === "accepted" || q.status === "enrolled";
function heardRows(s) {
  if (s.can.funnel) return FUNNEL.heard;
  const forms = s.queue.filter((q) => heardOf(q));
  return tally(forms.map(heardOf)).map(([k, n]) => { const mine = forms.filter((q) => heardOf(q) === k); return [k, n, mine.filter((q) => q.trial || q.status === "trial").length, mine.filter(enrolledQ).length]; });
}

// From the first website visit to a seat in a class.
function Pipeline({ s }) {
  const lost = CLOSE_REASONS.map((r) => [r, s.queue.filter((q) => q.closeReason === r).length]).filter((x) => x[1]).sort((a, b) => b[1] - a[1]);
  const heard = heardRows(s);
  const top = FUNNEL.steps[0][1];
  const worst = FUNNEL.form.slice(1).map(([k, n], i) => ({ k, drop: FUNNEL.form[i][1] - n })).sort((a, b) => b.drop - a.drop)[0];
  const leads = s.queue.filter((q) => q.kind === "lead"), forms = s.queue.filter((q) => q.kind !== "lead");
  const waiting = s.queue.filter((q) => q.status === "new" || q.status === "called" || q.status === "trial").length;
  return (
    <div className="stack">
      {s.can.funnel ? (
        <section className="card pad stack-sm">
          <div className="row between wrap"><h2 className="h2">From a website visit to a seat</h2><span className="muted tiny">This term. Australian visitors only, bots left out.</span></div>
          <div className="funnel">
            {FUNNEL.steps.map(([k, n], i) => (
              <div key={k}>
                <span className="num">{n}</span>
                <i style={{ "--r": n / top }} />
                <span className="funnel-k">{k}</span>
                <span className="muted tiny">{i ? `${Math.round((n / FUNNEL.steps[i - 1][1]) * 100)}% of the step before` : " "}</span>
              </div>
            ))}
          </div>
        </section>
      ) : (
        <section className="card facts">
          <Fact label="Enquiries" value={leads.length} sub="from the website" />
          <Fact label="Enrolment forms" value={forms.length} />
          <Fact label="Enrolled" value={forms.filter(enrolledQ).length} sub={`${pctOf(forms.filter(enrolledQ).length, forms.length)} of forms`} />
          <Fact label="Waiting on us" value={waiting} tone={waiting ? "amber" : ""} sub={waiting ? <Link to="/new">Open New families</Link> : ""} />
        </section>
      )}
      <div className="grid-2">
        <section className="card" style={s.can.funnel ? undefined : { gridColumn: "1 / -1" }}>
          <div className="pad" style={{ paddingBottom: 10 }}><h2 className="h2">By how they heard about us</h2></div>
          <div className="li th"><span className="grow">Answer on the form</span><span style={{ flex: "0 0 76px", textAlign: "right" }}>Got in touch</span><span style={{ flex: "0 0 50px", textAlign: "right" }}>Trial</span><span style={{ flex: "0 0 60px", textAlign: "right" }}>Enrolled</span></div>
          {heard.length === 0 && <div className="li muted">No enrolment form has an answer yet.</div>}
          {heard.map(([k, a, b, c]) => <div key={k} className="li"><span className="grow" style={{ fontWeight: 600 }}>{k}</span><span className="muted" style={{ flex: "0 0 76px", textAlign: "right" }}>{a}</span><span className="muted" style={{ flex: "0 0 50px", textAlign: "right" }}>{b}</span><span style={{ flex: "0 0 60px", textAlign: "right", fontWeight: 700 }}>{c}</span></div>)}
        </section>
        {s.can.funnel && <section className="card pad stack-sm">
          <h2 className="h2">Where the registration form loses people</h2>
          {FUNNEL.form.map(([k, n]) => <Meter key={k} label={k} value={n} max={FUNNEL.form[0][1]} text={n} tone={k === worst.k ? "var(--accent)" : undefined} />)}
          <span className="muted tiny">The biggest drop is at {worst.k.toLowerCase()}: {worst.drop} families stopped there.</span>
        </section>}
        <section className="card pad stack-sm" style={{ gridColumn: "1 / -1" }}>
          <div className="row between wrap"><h2 className="h2">Why enquiries didn't go ahead</h2><Link to="/new">New families</Link></div>
          {lost.length === 0 && <None>Nothing closed with a reason yet.</None>}
          {lost.map(([k, n]) => <Meter key={k} label={k} value={n} max={lost.reduce((m, x) => m + x[1], 0)} text={n} />)}
        </section>
      </div>
    </div>
  );
}

const SAMPLE_STATEMENTS = ["Lessons are at the right level for my child", "Tutors explain things clearly", "I hear enough about my child's progress", "Changes are communicated in good time"];
const SAMPLE_USES = ["Weekly", "A few times a term", "Rarely", "Never"];
const yearsLabel = (y) => (/^\d/.test(y) ? `Years ${y}` : y);
const surveyRows = (s) => s.survey.filter((r) => !r.archived);
function Feedback({ s }) {
  const { act } = useStore();
  const [subject, setSubject] = useState("All");
  const [year, setYear] = useState("All");
  const [q, setQ] = useState("");
  const every = surveyRows(s);
  const yearOptions = [...new Set(every.map((r) => r.year).filter(Boolean))].sort();
  const list = every.filter((r) => (subject === "All" || String(r.subject || "").includes(subject)) && (year === "All" || r.year === year));
  const avg = (k) => { const got = list.map((r) => r[k]).filter(Number.isFinite); return got.length ? `${(got.reduce((n, v) => n + v, 0) / got.length).toFixed(1)} / 5` : "No answers"; };
  const scored = list.filter((r) => Number.isFinite(r.nps));
  const pro = scored.filter((r) => r.nps >= 9).length, det = scored.filter((r) => r.nps <= 6).length;
  const nps = scored.length ? Math.round(((pro - det) / scored.length) * 100) : 0;
  const waiting = list.filter((r) => r.contact && !r.replied);
  const said = list.filter((r) => r.said && r.said.toLowerCase().includes(q.trim().toLowerCase()));
  const statements = (s.surveyMeta && s.surveyMeta.statements) || SAMPLE_STATEMENTS, uses = (s.surveyMeta && s.surveyMeta.uses) || SAMPLE_USES;
  if (every.length === 0) return <div className="card"><Empty title="No responses yet">Answers to the parent survey on the website show here.</Empty></div>;
  return (
    <div className="stack">
      <div className="row wrap">
        <Seg value={subject} onChange={setSubject} options={["All", ...SUBJECTS].map((v) => ({ value: v, label: v }))} />
        <Seg value={year} onChange={setYear} options={["All", ...yearOptions].map((v) => ({ value: v, label: v === "All" ? "All years" : yearsLabel(v) }))} />
      </div>
      {list.length === 0 ? <div className="card"><Empty title="No responses match">Clear the filters to see every response.</Empty></div> : (
        <>
          <section className="card facts">
            <Fact label="Responses" value={list.length} />
            <Fact label="Would recommend" value={nps > 0 ? `+${nps}` : nps} sub={`${pro} ${pro === 1 ? "promoter" : "promoters"}, ${det} ${det === 1 ? "detractor" : "detractors"}`} />
            <Fact label="Satisfaction" value={avg("sat")} />
            <Fact label="App usefulness" value={avg("app")} />
          </section>
          {waiting.length > 0 && (
            <section>
              <div className="section-head"><h2 className="h2">Asked to be contacted</h2></div>
              <div className="card">{waiting.map((r) => <div key={r.id} className="li wrap"><div className="grow">{r.familyId && s.families[r.familyId] ? <Link to={`/families/${r.familyId}`}>{r.parent}</Link> : <span style={{ fontWeight: 600 }}>{r.parent}</span>}{r.said && <div className="muted">“{r.said}”</div>}</div><Status tone="amber">Waiting for a reply</Status><LinkBtn onClick={() => act(A.survey(r.id, { replied: true }), "Marked as replied")}>Mark as replied</LinkBtn></div>)}</div>
            </section>
          )}
          <div className="grid-2">
            <section className="card pad stack-sm"><h2 className="h2">What parents agreed with</h2>{statements.map((t, i) => { const rated = list.filter((r) => r.agree[i] != null); const yes = rated.filter((r) => r.agree[i]).length; return <div key={t} className="stack-sm" style={{ gap: 4 }}><span className="row between"><span>{t}</span><span className="muted">{yes} of {rated.length}</span></span><div className="meter"><i style={{ width: `${(yes / (rated.length || 1)) * 100}%`, background: "var(--green-fill)" }} /></div></div>; })}</section>
            <section className="card pad stack-sm"><h2 className="h2">How often they open the app</h2>{uses.map((u) => { const n = list.filter((r) => r.use === u).length; return <Meter key={u} label={u} value={n} max={list.length} text={n} />; })}</section>
          </div>
          <section>
            <div className="section-head"><h2 className="h2">In their own words</h2><input className="input" style={{ width: 240 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search what parents wrote" aria-label="Search answers" /></div>
            <div className="card">{said.length === 0 && <div className="li muted">No written answer matches.</div>}{said.map((r) => <div key={r.id} className="li wrap"><span className="grow">“{r.said}”</span><span className="muted tiny">{[r.parent, yearsLabel(r.year || ""), r.subject, r.when].filter(Boolean).join(" · ")}</span></div>)}</div>
          </section>
        </>
      )}
    </div>
  );
}

// The table behind each tab, as rows for a spreadsheet.
function exportRows(tab, s, basis, group) {
  if (tab === "income") return [[group === "term" ? "Term" : "Month", "Invoices", "Invoiced", "Paid", "Unpaid"], ...incomeRows(s, basis, group).map((r) => [r.g, r.n, r.invoiced, r.paid, r.unpaid])];
  if (tab === "owing") return [["Family", "Invoice", "Amount", "Due", "Days late", "In Xero"], ...openInvoices(s).map((i) => [famName(s, i.familyId), i.no, i.amount, i.due, i.days || 0, i.xero === "synced" ? "Yes" : "No"])];
  if (tab === "attendance") { const a = attendanceStats(s); return [["Class", "Tutors", "Sessions held", "Attendances", "Came, on average"], ...a.perClass.map(({ c, held, came }) => [slot(c), tutorNames(s, c), held, came, per(came, held)]), [], ["Tutor", "Role", "Sessions", "Attendances", "Students a session"], ...a.perTutor.map(({ t, sessions, came }) => [t.name, t.role, sessions, came, per(came, sessions)])]; }
  if (tab === "students") return [["Student", "Year", "Subjects", "School", "Family", "Classes"], ...Object.values(s.students).map((st) => [fullName(st), st.year || "", (st.subjects || []).join(" and "), st.school || "", s.families[st.familyId] ? s.families[st.familyId].name : "", classesOf(s, st.id).map((c) => slot(c)).join("; ")])];
  if (tab === "pipeline") return [["Heard about us", "Got in touch", "Trial", "Enrolled"], ...heardRows(s)];
  if (tab === "feedback") return [["When", "Years", "Subjects", "Recommend (0 to 10)", "Satisfaction (1 to 5)", "App usefulness (1 to 5)", "Opens the app", "What they wrote", "Asked to be contacted"], ...surveyRows(s).map((r) => [r.when, r.year, r.subject, r.nps, r.sat, r.app, r.use, r.said, r.contact ? "Yes" : ""])];
  return [["Class", "Tutors", "Enrolled", "Seats", "Filled"], ...s.classes.map((c) => [slot(c), tutorNames(s, c), c.enrolled.length, c.cap, pctOf(c.enrolled.length, c.cap)])];
}

const TABS = [["overview", "Overview"], ["income", "Income"], ["owing", "Owing"], ["attendance", "Attendance"], ["classes", "How full classes are"], ["students", "Students"], ["pipeline", "New families"], ["feedback", "Parent feedback"]];
export default function Reports() {
  const { s, toast } = useStore();
  const [params] = useSearchParams();
  const [tab, setTab] = useState(TABS.some((t) => t[0] === params.get("tab")) ? params.get("tab") : "overview");
  const [basis, setBasis] = useState("invoiced");
  const [group, setGroup] = useState("term");
  const name = TABS.find((t) => t[0] === tab)[1];
  const save = () => { downloadCsv(`tenacity-${name.toLowerCase().replace(/\s+/g, "-")}`, exportRows(tab, s, basis, group)); toast(`${name} report downloaded as a spreadsheet`); };
  return (
    <div className="page">
      <div className="page-head">
        <h1 className="h1">Reports <span className="muted">{CAL.moneyTerm || CAL.termFull}</span></h1>
        <Btn icon="download" onClick={save}>Export</Btn>
      </div>
      <Tabs value={tab} onChange={setTab} options={TABS} />
      {tab === "overview" && <Overview s={s} />}
      {tab === "income" && <Income s={s} basis={basis} setBasis={setBasis} group={group} setGroup={setGroup} />}
      {tab === "owing" && <Owing s={s} />}
      {tab === "attendance" && <Attendance s={s} />}
      {tab === "classes" && <Utilisation s={s} />}
      {tab === "students" && <Students s={s} />}
      {tab === "pipeline" && <Pipeline s={s} />}
      {tab === "feedback" && <Feedback s={s} />}
    </div>
  );
}
