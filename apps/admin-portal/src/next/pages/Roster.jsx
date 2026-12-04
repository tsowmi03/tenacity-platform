import { useState } from "react";
import { Link } from "react-router-dom";
import { A, CAL, DAYS, TODAY, attending, coverFor, fbGaps, fullName, needed, rosterCheck, rostered, shiftsOn, slot, staffHours, tutorOf, useStore, wk } from "../store.jsx";
import { Avatar, Btn, Empty, LinkBtn, Menu, Modal, Status, downloadCsv, money } from "../ui.jsx";
import { dayParts } from "../live/dates";

const NEED = ["nobody", "a Head Tutor", "a Head Tutor and a Tutor"];

function CoverModal({ onClose }) {
  const { s, act } = useStore();
  const STAFF = s.staff;
  const [from, setFrom] = useState("");
  // This week's days, and on the live portal the same days next week: "0:tue" or "1:tue".
  const nextWeek = CAL.sample ? [] : DAYS.filter((d) => d.n && (s.rollDays || []).includes(d.n + 7)).map((d) => { const p = dayParts(d.n + 7); return { v: `1:${d.k}`, text: `${d.long} ${p.d} ${p.month}` }; });
  const [pick, setPick] = useState(`0:${TODAY || DAYS[0].k}`);
  const day = pick.slice(2), ahead = Number(pick[0]);
  const [to, setTo] = useState("");
  const [note, setNote] = useState("");
  const works = (id, d) => s.classes.some((c) => c.day === d && c.tutors.includes(id));
  const ok = from && works(from, day);
  const can = from ? coverFor(s, { staff: from, day }) : [];
  const dayName = DAYS.find((d) => d.k === day).long;
  return (
    <Modal title="A tutor is away" sub="Record the day off. Give their shifts to someone now, or sort the cover later" onClose={onClose}
      foot={<><Btn onClick={onClose}>Cancel</Btn><Btn tone="primary" disabled={!ok} onClick={() => { act(A.addLeave(from, day, note.trim(), to, ahead), to ? `${STAFF[to].name} is covering ${STAFF[from].name} on ${dayName}` : `${STAFF[from].name} is away on ${dayName}. Needs cover`); onClose(); }}>{to ? (CAL.sample ? "Swap and tell them both" : "Save and swap the shifts") : "Save, cover later"}</Btn></>}>
      <label className="field">Who is away?
        <select className="input" value={from} onChange={(e) => { setFrom(e.target.value); setTo(""); }}>
          <option value="">Choose a tutor</option>
          {Object.values(STAFF).map((t) => <option key={t.id} value={t.id}>{t.name} ({t.role})</option>)}
        </select>
      </label>
      <label className="field">Which day?
        <select className="input" value={pick} onChange={(e) => { setPick(e.target.value); setTo(""); }}>
          {DAYS.map((d) => <option key={d.k} value={`0:${d.k}`}>{d.long} {d.date} {d.month}</option>)}
          {nextWeek.map((d) => <option key={d.v} value={d.v}>{d.text}</option>)}
        </select>
      </label>
      {from && !works(from, day) && <div className="note warn">{STAFF[from].name} isn't rostered that day.</div>}
      <label className="field">Why? (optional)<input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Sick, exam, holiday" /></label>
      <label className="field">Who covers?
        <select className="input" value={to} onChange={(e) => setTo(e.target.value)}>
          <option value="">Decide later</option>
          {can.map((t, i) => <option key={t.id} value={t.id}>{t.name} ({t.role}, free and works {dayName}s){i === 0 ? " · best fit" : ""}</option>)}
        </select>
        {from && ok && can.length === 0 && <span className="muted tiny" style={{ fontWeight: 400 }}>Nobody who works {dayName}s is free. Change someone's days under Settings, Team.</span>}
      </label>
      {from && to && STAFF[from].role !== STAFF[to].role && <p className="tiny muted">{STAFF[to].name} is a {STAFF[to].role} covering a {STAFF[from].role}. Pay follows the person, not the shift.</p>}
    </Modal>
  );
}

function AddTutorModal({ classId, onClose }) {
  const { s, act } = useStore();
  const STAFF = s.staff;
  const c = s.classes.find((x) => x.id === classId);
  const busy = (id) => s.classes.some((x) => x.day === c.day && x.hour === c.hour && rostered(s, x).includes(id));
  const free = Object.values(STAFF).filter((t) => !busy(t.id)).sort((a, b) => a.rate - b.rate);
  return (
    <Modal title="Add a tutor" sub={`${slot(c)}, every week from now`} onClose={onClose} foot={<Btn onClick={onClose}>Cancel</Btn>}>
      <div>
        {free.map((t) => (
          <button key={t.id} type="button" className="pal-item" onClick={() => { act(A.addTutor(c.id, t.id), `${t.name} added to ${slot(c)}${CAL.sample ? ". They've been told" : ""}`); onClose(); }}>
            <span className="grow">{t.name}</span>
            <span className="muted tiny">{t.role}, ${t.rate} an hour · {s.classes.some((x) => x.day === c.day && rostered(s, x).includes(t.id)) ? "already in that day" : "not in that day"}</span>
          </button>
        ))}
      </div>
    </Modal>
  );
}

export default function Roster() {
  const { s, act, toast } = useStore();
  const [cover, setCover] = useState(false);
  const [adding, setAdding] = useState(null);
  const STAFF = s.staff;
  const hours = staffHours(s);
  const wages = Object.keys(STAFF).reduce((n, k) => n + hours[k] * STAFF[k].rate, 0);
  // In a week with no roll, the page shows the standing timetable and nothing to fix.
  const checks = s.classes.map((c) => ({ c, chk: wk(s, c.id).missing ? { kind: "plan" } : rosterCheck(s, c) }));
  const leave = s.leave.filter((l) => !l.past || l.to);
  const paySheet = () => {
    const rows = [["Name", "Role", "Hours", "Rate", "Pay"], ...Object.values(STAFF).map((t) => [t.full || t.name, t.role, hours[t.id], t.rate, hours[t.id] * t.rate]), ["Total", "", "", "", wages]];
    downloadCsv(`tenacity-pay-${CAL.label.replace(/\s+/g, "-").toLowerCase()}`, rows);
    toast("Pay sheet downloaded");
  };
  const toFix = checks.filter((x) => x.chk.kind === "over" || x.chk.kind === "under").length;
  const gaps = fbGaps(s);
  const todo = gaps.filter((st) => !st.fbNudged);
  const gapTutors = [...new Set(gaps.map((st) => tutorOf(s, st.id)).filter(Boolean).map((t) => t.name))];
  const dayLabel = (l) => l.date || `${DAYS.find((d) => d.k === l.day).long} ${DAYS.find((d) => d.k === l.day).date} Feb`;

  return (
    <div className="page">
      <div className="page-head">
        <h1 className="h1">Roster and pay <span className="muted">{!CAL.inTerm ? "no classes this week" : toFix ? `${toFix} ${toFix === 1 ? "class" : "classes"} to fix` : "every class matches"}</span></h1>
        <Btn onClick={() => setCover(true)}>A tutor is away</Btn>
      </div>

      <div className="cols">
        <div className="stack" style={{ gap: 16 }}>
          {leave.length > 0 && (
            <section>
              <div className="section-head"><h2 className="h2">Time off</h2><span className="muted tiny">{CAL.sample ? "Tutors ask in the app. " : ""}Days they can work are under Settings, Team.</span></div>
              <div className="card">
                {leave.map((l) => {
                  const who = STAFF[l.staff], best = l.to ? null : coverFor(s, l)[0], n = shiftsOn(s, l.staff, l.day);
                  return (
                    <div key={l.id} className="li wrap">
                      <Avatar one name={who.name} />
                      <div className="grow"><span style={{ fontWeight: 700 }}>{who.name}</span><span className="muted"> · {dayLabel(l)}</span><div className="muted tiny">{l.note || "No reason given"} · asked {l.asked}{!l.to ? ` · ${n} ${n === 1 ? "class" : "classes"} to cover` : ""}</div></div>
                      {l.to ? <><span className="muted">{STAFF[l.to].name} {l.past ? "covered" : "is covering"}</span>{!l.past && <LinkBtn tone="quiet" onClick={() => act(A.undoCover(l.id), `Time off removed. ${who.name} has the shifts back`)}>Undo</LinkBtn>}</> : (
                        <>
                          <Status tone="amber">Needs cover</Status>
                          {best ? <Btn size="sm" onClick={() => act(A.coverLeave(l.id, best.id), `${best.name} is covering ${who.name}${CAL.sample ? ". Both told" : ""}`)}>Give {best.name} the shifts</Btn> : <span className="muted tiny">Nobody is free</span>}
                          <LinkBtn tone="quiet" onClick={() => act(A.cancelLeave(l.id), "Time off removed")}>Remove</LinkBtn>
                        </>
                      )}
                      {best && <span className="muted tiny" style={{ flex: "1 1 100%" }}>{best.name} is a {best.role}, free that day and works {DAYS.find((d) => d.k === l.day).long}s.{coverFor(s, l).length > 1 ? ` Also free: ${coverFor(s, l).slice(1).map((t) => t.name).join(", ")}.` : ""}</span>}
                    </div>
                  );
                })}
              </div>
            </section>
          )}
          {DAYS.map((d) => (
            <section key={d.k}>
              <div className="section-head"><h2 className="h2 row">{d.long}{CAL.inTerm ? ` ${d.date}` : ""}{d.k === TODAY && <Status tone="amber">Today</Status>}</h2>{d.k === TODAY && <span className="muted tiny">Shifts go out at 10am</span>}</div>
              <div className="card">
                {checks.filter((x) => x.c.day === d.k).sort((a, b) => a.c.hour - b.c.hour).map(({ c, chk }) => {
                  const n = attending(s, c);
                  const off = wk(s, c.id).off;
                  return (
                    <div key={c.id} className="li wrap">
                      <span style={{ flex: "0 0 96px", fontWeight: 700 }}>{c.time}{c.name && <span className="muted tiny" style={{ display: "block", fontWeight: 500 }}>{c.name}</span>}</span>
                      <span className="row wrap" style={{ flex: "1 1 180px", gap: "4px 14px" }}>{rostered(s, c).map((t) => <span key={t} className="row" style={{ gap: 6 }}><Avatar one name={STAFF[t].name} size={24} />{STAFF[t].name}</span>)}{rostered(s, c).length === 0 && <span className="muted">Nobody</span>}</span>
                      <span className="row wrap" style={{ flex: "2 1 260px", justifyContent: "flex-end" }}>
                        {chk.kind === "ok" && <span className="muted tiny">{n} coming</span>}
                        {chk.kind === "plan" && <span className="muted tiny">{c.enrolled.length} enrolled</span>}
                        {chk.kind === "off" && <span className="muted tiny">Cancelled</span>}
                        {(chk.kind === "over" || chk.kind === "under") && <><span className="muted tiny">{n} coming</span><Status tone={chk.kind === "under" ? "red" : "amber"}>{chk.kind === "under" ? `Needs ${NEED[needed(n)]}` : n === 0 ? "Nobody needed" : `${STAFF[chk.staff].name} isn't needed`}</Status></>}
                        {chk.kind === "over" && <Btn size="sm" onClick={() => act(A.takeOff(c.id, chk.staff), `${STAFF[chk.staff].name} taken off ${c.time}`)}>Take {STAFF[chk.staff].name} off</Btn>}
                        {chk.kind === "under" && (chk.staff
                          ? <Btn size="sm" onClick={() => act(A.putBack(c.id, chk.staff), `${STAFF[chk.staff].name} is back on ${c.time}`)}>Put {STAFF[chk.staff].name} back</Btn>
                          : <Btn size="sm" onClick={() => setAdding(c.id)}>Add a tutor</Btn>)}
                        {chk.kind === "ok" && off.map((t) => <LinkBtn key={t} tone="quiet" onClick={() => act(A.putBack(c.id, t), `${STAFF[t].name} is back on`)}>Put {STAFF[t].name} back</LinkBtn>)}
                        {chk.kind !== "off" && <Menu label={`Change who is on ${c.time}`} items={[
                          { label: "Add a tutor to this class", icon: "userPlus", run: () => setAdding(c.id) },
                          ...(chk.kind === "plan" ? [] : rostered(s, c).map((t) => ({ label: `Take ${STAFF[t].name} off this ${CAL.nextWeek ? "coming " : ""}week`, icon: "x", run: () => act(A.takeOff(c.id, t), `${STAFF[t].name} taken off ${c.time}`) }))),
                        ]} />}
                      </span>
                      {chk.kind === "over" && chk.gap && <span className="muted tiny" style={{ flex: "1 1 100%" }}>{STAFF[chk.staff].name} has classes either side of this one.</span>}
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
          <p className="muted tiny">The rule: 3 or 4 students need a Head Tutor and a Tutor. 1 or 2 need a Head Tutor only. An empty class needs nobody. Re-roster between 9am and 10am, before shifts go out.</p>
        </div>

        <section style={{ position: "sticky", top: 24 }}>
          <div className="section-head"><h2 className="h2">{CAL.nextWeek && CAL.inTerm ? "Pay next week" : "Pay this week"}</h2>{s.weekPaid && <Status tone="green">Paid</Status>}</div>
          <div className="card">
            {!CAL.inTerm && <Empty title="Nothing to pay">No classes run this week.</Empty>}
            {CAL.inTerm && Object.values(STAFF).map((t) => (
              <div key={t.id} className="li">
                <Avatar one name={t.name} />
                <div className="grow"><span style={{ fontWeight: 600 }}>{t.name}</span><br /><span className="muted tiny">{t.role} · {hours[t.id]} {hours[t.id] === 1 ? "hour" : "hours"} at ${t.rate}</span></div>
                <span style={{ fontWeight: 700 }}>{money(hours[t.id] * t.rate)}</span>
              </div>
            ))}
            {CAL.inTerm && <div className="li"><span className="grow" style={{ fontWeight: 600 }}>Total</span><span className="num" style={{ fontSize: 22 }}>{money(wages)}</span></div>}
            {CAL.inTerm && <div className="card-foot">
              <LinkBtn onClick={paySheet}>Download pay sheet</LinkBtn>
              {s.can.payWeek && (s.weekPaid ? <LinkBtn onClick={() => act(A.unpayWeek(), "Week is no longer marked as paid")}>Undo paid</LinkBtn> : <Btn tone="primary" disabled={!wages} onClick={() => act(A.payWeek(), "Week marked as paid")}>Mark week paid</Btn>)}
            </div>}
            {s.can.payWeek && s.lastWeek && <div className="card-foot">
              <span className="muted tiny">Last week, from the rolls: {money(s.lastWeek.total)} for {s.lastWeek.lines.length} {s.lastWeek.lines.length === 1 ? "person" : "people"}</span>
              {s.lastWeek.paid ? <span className="row" style={{ gap: 10 }}><Status tone="green">Paid</Status><LinkBtn onClick={() => act(A.unpayWeek("last"), "Last week is no longer marked as paid")}>Undo paid</LinkBtn></span> : <Btn size="sm" onClick={() => act(A.payWeek("last"), "Last week marked as paid")}>Mark last week paid</Btn>}
            </div>}
          </div>
          <div className="section-head" style={{ marginTop: 24 }}><h2 className="h2">Tutor feedback</h2></div>
          <div className="card">
            {gaps.length === 0 && <div className="li muted">Every student has had feedback in the last two weeks.</div>}
            {gaps.map((st) => <div key={st.id} className="li"><span className="grow"><Link to={`/families/${st.familyId}`}>{fullName(st)}</Link><span className="muted tiny"> · {st.feedbackBy || (tutorOf(s, st.id) ? tutorOf(s, st.id).name : "No tutor")}</span></span><span className="muted">{st.fbNudged ? "Reminded today" : `${st.fbDays} days`}</span></div>)}
            {gaps.length > 0 && <div className="card-foot"><span className="muted tiny">No feedback written for two weeks or more.</span>{s.can.nudgeFeedback && <Btn size="sm" disabled={!todo.length} onClick={() => act(A.nudgeFeedback(todo.map((st) => st.id)), "Reminder sent in the app")}>{gapTutors.length === 1 ? `Remind ${gapTutors[0]}` : "Remind their tutors"}</Btn>}</div>}
          </div>
        </section>
      </div>
      {cover && <CoverModal onClose={() => setCover(false)} />}
      {adding && <AddTutorModal classId={adding} onClose={() => setAdding(null)} />}
    </div>
  );
}
