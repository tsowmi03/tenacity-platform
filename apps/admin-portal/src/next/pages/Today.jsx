import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { A, CAL, DAYS, TODAY, TOMORROW, WEEK, attending, rosterCheck, toCheckOn, tutorNames, useStore, wk } from "../store.jsx";
import { tasksFor } from "../tasks.js";
import { SessionDrawer, roll, seatsOf } from "../dialogs.jsx";
import { Avatar, Btn, Empty, Icon, LinkBtn, Seats, Seg, Status } from "../ui.jsx";

const AREA_ICON = { Roster: "roster", Enquiry: "phone", Enrolments: "userPlus", Money: "dollar", Waitlist: "seat" };
// Every task seen since the page loaded, so the tally can show how many are cleared.
const seen = new Set();

function Todo({ t }) {
  const { act } = useStore();
  const go = useNavigate();
  const [phase, setPhase] = useState("");
  const fire = (a, tick) => {
    if (a.go) return go(a.go);
    if (!tick && a.done) tick = true;
    setPhase(tick ? "ticked" : "leaving");
    if (tick) setTimeout(() => setPhase("ticked leaving"), 420);
    setTimeout(() => act(a.run, a.done || "Left as it is"), tick ? 700 : 280);
  };
  const ticked = phase.includes("ticked");
  return (
    <div className={`todo-wrap ${phase.includes("leaving") ? "leaving" : ""}`}>
      <div className={`todo ${ticked ? "ticked" : ""}`}>
        <span className={`ring ${t.tone}`} title={t.area}><Icon name={ticked ? "check" : AREA_ICON[t.area]} size={ticked ? 18 : 16} strokeWidth={ticked ? 3 : 2} /></span>
        <div>
          <div className="todo-title"><span>{t.title}</span>{t.tag && <Status tone={t.tone}>{t.tag}</Status>}</div>
          <div className="muted">{t.text}</div>
        </div>
        <div className="todo-acts">
          {t.secondary && <LinkBtn tone="quiet" onClick={() => fire(t.secondary, false)}>{t.secondary.label}</LinkBtn>}
          <Btn size="sm" onClick={() => fire(t.primary, true)}>{t.primary.label}{t.primary.go && <Icon name="right" size={14} />}</Btn>
        </div>
      </div>
    </div>
  );
}

function Who({ people }) {
  if (!people.length) return <span className="muted" style={{ fontWeight: 500 }}>Nobody enrolled</span>;
  return people.map(({ st, kind }, i) => (
    <span key={st.id} className={kind === "away" ? "muted" : ""}>
      {i > 0 && ", "}
      {kind === "away" ? <s>{st.first}</s> : st.first}
      {kind === "oneoff" && <span className="muted" style={{ whiteSpace: "nowrap", fontWeight: 500 }}> (one-off)</span>}
    </span>
  ));
}

export default function Today() {
  const { s, act } = useStore();
  const [open, setOpen] = useState(null);
  const [day, setDay] = useState(TODAY || TOMORROW);
  const quiet = toCheckOn(s);
  const recent = s.activity.filter((a) => !a.minor).slice(0, 4);
  const cap = (t) => t[0].toUpperCase() + t.slice(1);
  const tasks = tasksFor(s);
  tasks.forEach((t) => seen.add(t.id));
  const cleared = [...seen].filter((id) => !tasks.some((t) => t.id === id)).length;
  const classes = s.classes.filter((c) => c.day === day).sort((a, b) => a.hour - b.hour);
  const coming = classes.reduce((n, c) => n + (wk(s, c.id).cancelled ? 0 : attending(s, c)), 0);

  return (
    <div className="page">
      <div className="page-head">
        <h1 className="h1">{CAL.label}</h1>
        <div className="term" role="img" aria-label={CAL.weekText.replace(" · ", ", ")}>
          {CAL.weekText}
          {CAL.inTerm && <span className="term-bar">{Array.from({ length: CAL.weeks }, (_, i) => <i key={i} className={i < WEEK - 1 ? "past" : i === WEEK - 1 ? "now" : ""} />)}</span>}
        </div>
      </div>

      <div className="today">
        <section>
          <div className="section-head">
            <h2 className="h2">To do</h2>
            {seen.size > 0 && (
              <div className="tally" role="img" aria-label={`${cleared} of ${seen.size} cleared`}>
                {cleared} of {seen.size} cleared
                <span>{[...seen].map((id, i) => <i key={id} className={i < cleared ? "on" : ""} />)}</span>
              </div>
            )}
          </div>
          <div className="card">
            {tasks.map((t) => <Todo key={t.id} t={t} />)}
            {tasks.length === 0 && <Empty good title="All clear">Rosters match, nobody is waiting on a call and no invoice needs a reminder.</Empty>}
          </div>
        </section>

        <section className="tonight">
          <div className="section-head">
            <h2 className="h2">{!CAL.inTerm ? "This week" : day === TODAY ? "Tonight" : (DAYS.find((d) => d.k === day) || {}).long} {CAL.inTerm && <span className="muted" style={{ fontFamily: "var(--font)", fontSize: 13, fontWeight: 500, letterSpacing: 0 }}>{coming} students</span>}</h2>
            {CAL.inTerm && TODAY && TOMORROW && <Seg value={day} onChange={setDay} options={[{ value: TODAY, label: "Tonight" }, { value: TOMORROW, label: CAL.tomorrowLabel }]} />}
          </div>
          {!CAL.inTerm && <div className="card"><Empty title="No classes this week">{CAL.holiday}</Empty></div>}
          {CAL.inTerm && <div className="card">
            {classes.map((c) => {
              const w = wk(s, c.id);
              const chk = rosterCheck(s, c);
              const [clock, half] = [c.time.replace(/[ap]m/, ""), c.time.slice(-2)];
              return (
                <button key={c.id} type="button" className={`tl-row ${w.cancelled ? "off" : ""}`} onClick={() => setOpen(c.id)}>
                  <span className="tl-time">{clock}<small>{half}</small></span>
                  <span className="tl-rail"><i /></span>
                  <span className="tl-body">
                    <span className="row between"><b style={{ fontWeight: 700 }}>{w.cancelled ? "Cancelled this week" : <Who people={roll(s, c)} />}</b>{!w.cancelled && <Seats {...seatsOf(s, c)} />}</span>
                    <span className="row between" style={{ minHeight: 22 }}>
                      <span className="muted tiny">{w.cancelled ? "Tokens given to each family" : tutorNames(s, c)}</span>
                      {!w.cancelled && (chk.kind === "over" || chk.kind === "under") && <Status tone={chk.kind === "under" ? "red" : "amber"}>Roster to fix</Status>}
                    </span>
                  </span>
                </button>
              );
            })}
            {classes.length === 0 && <Empty title="No classes on this day" />}
          </div>}
          {CAL.inTerm && <p className="muted tiny" style={{ margin: "10px 4px 0" }}>9am parents are reminded and same-day bookings close. 10am tutors get their shifts. <Link to="/classes">Whole week</Link></p>}
        </section>

        {quiet.length > 0 && (
          <section>
            <div className="section-head">
              <h2 className="h2">Families to check on</h2>
              <span className="muted tiny">{s.can.appActivity ? "Going quiet in the app, missing lessons or behind on an invoice" : "Missing lessons, behind on an invoice or unhappy in the survey"}</span>
            </div>
            <div className="card">
              {quiet.slice(0, 3).map(({ f, why }) => (
                <div key={f.id} className="li wrap">
                  <Avatar name={f.name} />
                  <div className="grow"><Link to={`/families/${f.id}`} style={{ fontWeight: 700 }}>{f.name} family</Link><div className="muted">{cap(why.join(", "))}.</div></div>
                  <a className="btn sm" href={`tel:${f.phone.replace(/\s/g, "")}`}><Icon name="phone" size={14} />{f.phone}</a>
                  <LinkBtn tone="quiet" onClick={() => act(A.checkedIn(f.id), `Checked in with the ${f.name} family`)}>Done</LinkBtn>
                </div>
              ))}
              {quiet.length > 3 && <div className="li"><Link to="/families?show=check">All {quiet.length} families</Link></div>}
            </div>
          </section>
        )}

        <section>
          <div className="section-head">
            <h2 className="h2">Recent</h2>
            <Link to="/settings?tab=activity">All activity</Link>
          </div>
          <div className="card">
            {recent.length === 0 && <Empty title="Nothing yet" />}
            {recent.map((a) => (
              <div key={a.id} className="li" style={{ alignItems: "flex-start" }}>
                <span className="muted tiny" style={{ flex: "0 0 72px", paddingTop: 2 }}>{a.when}</span>
                <span className="grow">{a.text}</span>
                {a.familyId && s.families[a.familyId] && <Link to={`/families/${a.familyId}`}>Open</Link>}
              </div>
            ))}
          </div>
        </section>
      </div>
      {open && <SessionDrawer classId={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
