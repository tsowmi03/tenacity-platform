import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { A, CAL, DAYS, HOURS, SEAT_GOAL, yearText, TODAY, WEEK, attending, classLength, cls, freePermanent, weekly, fullName, rosterCheck, seatMatches, slot, subjectText, tutorNames, useStore, wk } from "../store.jsx";
import { ClassDrawer, ClassModal, roll, seatsOf, useConfirm } from "../dialogs.jsx";
import { Avatar, Btn, Empty, LinkBtn, Seats, Seg, Status } from "../ui.jsx";

const WAIT = { active: "Waiting", offered: "Seat offered", accepted: "Moved in", removed: "Taken off" };

function Cell({ c, open, dim, onOpen }) {
  const { s } = useStore();
  const w = wk(s, c.id);
  const chk = rosterCheck(s, c);
  const free = freePermanent(c);
  const waiting = s.waitlist.filter((x) => x.classId === c.id && (x.status === "active" || x.status === "offered")).length;
  const fix = !w.cancelled && (chk.kind === "over" || chk.kind === "under");
  const people = roll(s, c);
  return (
    <button type="button" className={`cell ${open ? "sel" : ""} ${dim ? "dim" : ""} ${w.cancelled ? "off" : ""}`} onClick={onOpen}>
      <span className="row between wrap" style={{ gap: 6 }}>
        <Seats {...seatsOf(s, c)} size={13} />
        {w.cancelled ? <Status tone="red">Cancelled</Status> : free > 0 ? <Status tone="green">{free} free</Status> : <span className="muted tiny" style={{ fontWeight: 600 }}>Full</span>}
      </span>
      {(c.name || (c.end && classLength(c) !== 1)) && (
        <span className="row wrap" style={{ gap: "0 6px", alignItems: "baseline" }}>
          {c.name && <b style={{ fontWeight: 700 }}>{c.name}</b>}
          {c.end && classLength(c) !== 1 && <span className="muted tiny">until {c.end}</span>}
        </span>
      )}
      <span className="cell-names">
        {people.length === 0 && <span className="muted">Nobody enrolled</span>}
        {people.map(({ st, kind }, i) => <span key={st.id} className={kind === "away" ? "muted" : ""}>{i > 0 && ", "}{kind === "away" ? <s>{st.first}</s> : st.first}{kind === "oneoff" && <span className="muted" style={{ whiteSpace: "nowrap", fontWeight: 500 }}> (one-off)</span>}</span>)}
      </span>
      <span className="row wrap tiny" style={{ gap: "4px 8px", marginTop: "auto" }}>
        <span className="muted">{w.cancelled ? "Tokens given to each family" : tutorNames(s, c)}</span>
        {fix && <Status tone={chk.kind === "under" ? "red" : "amber"}>Roster to fix</Status>}
        {waiting > 0 && <span className="muted">· {waiting} waiting</span>}
      </span>
    </button>
  );
}

function Waitlist() {
  const { s, act } = useStore();
  const [ask, asking] = useConfirm();
  const [show, setShow] = useState("open");
  const list = s.waitlist.filter((w) => (show === "open" ? w.status === "active" || w.status === "offered" : w.status === "accepted" || w.status === "removed"));
  return (
    <div className="stack-sm">
      <div className="row between wrap">
        <Seg value={show} onChange={setShow} options={[{ value: "open", label: "Waiting", count: s.waitlist.filter((w) => w.status === "active" || w.status === "offered").length }, { value: "past", label: "History" }]} />
        <span className="muted tiny">Current families who want to swap into a full class. First come, first served.</span>
      </div>
      <section className="card">
        {list.length === 0 && <Empty good={show === "open"} title={show === "open" ? "Nobody is waiting" : "No history yet"}>Add a student to a waitlist from their family page.</Empty>}
        {list.map((w) => {
          const st = s.students[w.studentId], c = cls(s, w.classId), free = c ? freePermanent(c) : 0;
          return (
            <div key={w.id} className="li wrap">
              <Avatar name={fullName(st)} />
              <div className="grow"><Link to={`/families/${st.familyId}`}>{fullName(st)}</Link><span className="muted"> wants {c ? slot(c) : "a class that was deleted"}</span><div className="muted tiny">Since {w.added}{w.from && cls(s, w.from) ? ` · now in ${slot(cls(s, w.from))}` : ""}{w.reason ? ` · ${w.reason}` : ""}</div></div>
              <Status tone={w.status === "offered" ? "amber" : w.status === "accepted" ? "green" : ""}>{WAIT[w.status]}{w.status === "offered" ? ` until ${w.expires}` : ""}</Status>
              {show === "open" && <span className="row" style={{ gap: 14 }}>
                {free > 0 ? <>{w.status === "active" && <LinkBtn onClick={() => act(A.waitOffer(w.id), "Seat offered. The family has been told")}>Offer the seat</LinkBtn>}<LinkBtn onClick={() => act(A.waitPromote(w.id), `${st.first} moved into ${slot(c)}`)}>Move them in</LinkBtn></> : <span className="muted tiny">Class is full</span>}
                <LinkBtn tone="danger" onClick={() => ask({ title: "Take them off the waitlist?", text: "They lose their place in the queue for this class.", confirm: "Take off", onConfirm: () => act(A.waitRemove(w.id), "Taken off the waitlist") })}>Take off</LinkBtn>
              </span>}
            </div>
          );
        })}
      </section>
      {asking}
    </div>
  );
}

// Every free seat, with the people who could take it.
function FreeSeats({ onOpen }) {
  const { s, act } = useStore();
  const seats = weekly(s).reduce((n, c) => n + c.enrolled.length, 0);
  const cap = weekly(s).reduce((n, c) => n + c.cap, 0);
  const order = (c) => DAYS.findIndex((d) => d.k === c.day) * 10 + c.hour;
  const free = weekly(s).filter((c) => freePermanent(c) > 0).sort((a, b) => order(a) - order(b)).map((c) => ({ c, m: seatMatches(s, c) }));
  // An enquiry that fits three or more classes is listed once, not under every class.
  const fits = {};
  free.forEach(({ c, m }) => m.forEach((x) => { if (x.kind === "lead") (fits[x.q.id] = fits[x.q.id] || []).push(c); }));
  const anywhere = s.queue.filter((q) => fits[q.id] && fits[q.id].length > 2);
  const rows = free.map(({ c, m }) => ({ c, m: m.filter((x) => !(x.kind === "lead" && anywhere.includes(x.q))) }));
  const matched = free.filter((x) => x.m.length).length;
  const withPeople = rows.filter((x) => x.m.length);
  const none = rows.filter((x) => !x.m.length);
  const toGo = Math.max(0, SEAT_GOAL - seats);
  return (
    <div className="stack-sm">
      <section className="card pad stack-sm">
        <div className="row between wrap">
          <span><span className="num">{seats}</span><span className="muted"> of {cap} seats filled</span></span>
          <span className={toGo ? "muted" : "green"} style={{ fontWeight: 600 }}>{toGo ? `${toGo} more to reach the 2027 goal of ${SEAT_GOAL}` : `The 2027 goal of ${SEAT_GOAL} is reached`}</span>
        </div>
        <div className="goal" role="img" aria-label={`${seats} of ${cap} seats filled, goal ${SEAT_GOAL}`}><i style={{ width: `${(seats / cap) * 100}%` }} /><b style={{ left: `${(SEAT_GOAL / cap) * 100}%` }}><span>Goal {SEAT_GOAL}</span></b></div>
        <span className="muted tiny">{cap - seats} free seats. {matched} of the {free.length} classes with room have someone who could take one: the waitlist, a form that asks for that time, or an enquiry whose days fit.</span>
      </section>
      {free.length === 0 && <div className="card"><Empty good title="Every seat is taken">New families go on a waitlist from their family page.</Empty></div>}
      {anywhere.length > 0 && (
        <section className="card">
          <div className="card-head"><span style={{ fontWeight: 700, fontSize: 15 }}>Could take a seat in several classes</span></div>
          {anywhere.map((q) => (
            <div key={q.id} className="li wrap">
              <Avatar name={q.carer} />
              <div className="grow"><Link to={`/new/${q.id}`}>{q.carer}</Link><span className="muted"> · enquiry{q.year ? `, Year ${q.year}` : ""} {subjectText(q.asked)}</span><div className="muted tiny">Can do: {q.days.toLowerCase()} · fits {fits[q.id].length} classes with room</div></div>
              <select className="input" style={{ width: "auto" }} aria-label={`Book a free trial for ${q.carer}`} value="" onChange={(e) => { const c = cls(s, e.target.value); act(A.queue(q.id, { status: "trial", trial: `${slot(c)}, next week` }), `Free trial booked for ${q.carer} in ${slot(c)}. Family emailed`); }}>
                <option value="" disabled>Book a free trial in…</option>
                {fits[q.id].map((c) => <option key={c.id} value={c.id}>{slot(c)} · {freePermanent(c)} free</option>)}
              </select>
            </div>
          ))}
        </section>
      )}
      {withPeople.map(({ c, m }) => (
        <section key={c.id} className="card">
          <div className="card-head">
            <button type="button" className="link-btn" style={{ fontWeight: 700, fontSize: 15 }} onClick={() => onOpen(c.id)}>{slot(c)}</button>
            <span className="row" style={{ gap: 10 }}><span className="muted tiny hide-sm">{tutorNames(s, c)}</span><Seats taken={c.enrolled.length} total={c.cap} /><Status tone="green">{freePermanent(c)} free</Status></span>
          </div>
          {m.map((x) => {
            if (x.kind === "wait") return (
              <div key={x.w.id} className="li wrap">
                <Avatar name={fullName(x.st)} />
                <div className="grow"><Link to={`/families/${x.st.familyId}`}>{fullName(x.st)}</Link><span className="muted"> · on the waitlist{x.w.from && cls(s, x.w.from) ? ` to swap from ${slot(cls(s, x.w.from))}` : ""}</span><div className="muted tiny">Since {x.w.added}{x.w.reason ? ` · ${x.w.reason}` : ""}</div></div>
                {x.w.status === "offered" ? <Status tone="amber">Offered until {x.w.expires}</Status> : <LinkBtn onClick={() => act(A.waitOffer(x.w.id), "Seat offered. The family has been told")}>Offer the seat</LinkBtn>}
                <Btn size="sm" onClick={() => act(A.waitPromote(x.w.id), `${x.st.first} moved into ${slot(c)}`)}>Move them in</Btn>
              </div>
            );
            const q = x.q;
            return (
              <div key={q.id} className="li wrap">
                <Avatar name={q.carer} />
                <div className="grow"><Link to={`/new/${q.id}`}>{q.carer}</Link><span className="muted"> · {x.kind === "form" ? `enrolment form for ${q.student}, ${yearText(q.year)}` : `enquiry, ${yearText(q.year)} ${subjectText(q.asked)}`}</span><div className="muted tiny">{x.kind === "form" ? "Asked for this class" : `Can do: ${q.days.toLowerCase()}`}{q.trial ? ` · trial booked ${q.trial}` : ""}</div></div>
                {x.kind === "lead" && !q.trial && <Btn size="sm" onClick={() => act(A.queue(q.id, { status: "trial", trial: `${slot(c)}, next week` }), `Free trial booked for ${q.carer}. Family emailed`)}>Book a trial here</Btn>}
                {x.kind === "form" && <Link className="btn sm" to={`/new/${q.id}`}>Review the form</Link>}
              </div>
            );
          })}
        </section>
      ))}
      {none.length > 0 && <p className="muted tiny">Room, with nobody asking for that time in particular: {none.map((x) => `${slot(x.c)} (${freePermanent(x.c)})`).join(", ")}.</p>}
    </div>
  );
}

export default function Classes() {
  const { s } = useStore();
  const [params, setParams] = useSearchParams();
  const [show, setShow] = useState("all");
  const [view, setView] = useState(params.get("view") || "week");
  const [creating, setCreating] = useState(false);
  const open = params.get("c");
  const seats = weekly(s).reduce((n, c) => n + c.enrolled.length, 0);
  const total = weekly(s).reduce((n, c) => n + c.cap, 0);
  const toFix = (c) => { const k = rosterCheck(s, c).kind; return k === "over" || k === "under"; };
  const waiting = s.waitlist.filter((w) => w.status === "active" || w.status === "offered").length;

  return (
    <div className="page">
      <div className="page-head">
        <h1 className="h1">Classes <span className="muted">{CAL.inTerm ? `Week ${WEEK} · ` : ""}{seats} of {total} seats filled</span></h1>
        <div className="row wrap" style={{ gap: 12 }}>
          <Seg value={view} onChange={setView} options={[{ value: "week", label: !CAL.inTerm ? "Timetable" : CAL.nextWeek ? "Next week" : "This week" }, { value: "free", label: "Free seats", count: total - seats }, { value: "wait", label: "Waitlist", count: waiting }]} />
          <Btn tone="primary" icon="plus" onClick={() => setCreating(true)}>New class</Btn>
        </div>
      </div>

      {view === "free" ? <FreeSeats onOpen={(id) => setParams({ c: id })} /> : view === "wait" ? <Waitlist /> : (
        <>
          <div className="row between wrap" style={{ marginBottom: 14 }}>
            <Seg value={show} onChange={setShow} options={[{ value: "all", label: "All" }, { value: "free", label: "With a free seat", count: s.classes.filter((c) => freePermanent(c) > 0).length }, { value: "fix", label: "Roster to fix", count: s.classes.filter(toFix).length }]} />
            <div className="legend">
              <span><span className="seats"><i className="on" /></span>enrolled</span>
              <span><span className="seats"><i className="oneoff" /></span>one-off</span>
              <span><span className="seats"><i className="away" /></span>away</span>
              <span><span className="seats"><i /></span>free</span>
            </div>
          </div>
          <div style={{ overflowX: "auto", padding: 4, margin: -4 }}>
            <div className="week" style={{ gridTemplateColumns: `52px repeat(${DAYS.length}, minmax(${DAYS.length > 4 ? 136 : 160}px, 1fr))`, minWidth: 80 + DAYS.length * (DAYS.length > 4 ? 146 : 160) }}>
              <span />
              {DAYS.map((d) => (
                <div key={d.k} className={`week-day ${d.k === TODAY ? "now" : ""}`}>
                  {d.long}{CAL.inTerm && <small>{d.date} {String(d.month || "").slice(0, 3)}</small>}{d.k === TODAY && <Status>Today</Status>}
                </div>
              ))}
              {HOURS.map((h) => [
                <div key={h.k} className="week-time">{h.time.replace(/[ap]m$/, "").replace(":00", "")}<small>{h.time.slice(-2)}</small></div>,
                ...DAYS.map((d) => (
                  <div key={d.k + h.k} className="slot">
                    {s.classes.filter((x) => x.day === d.k && x.hour === h.k).map((c) => (
                      <Cell key={c.id} c={c} open={open === c.id} dim={(show === "free" && freePermanent(c) <= 0) || (show === "fix" && !toFix(c))} onOpen={() => setParams({ c: c.id })} />
                    ))}
                  </div>
                )),
              ])}
            </div>
          </div>
          <p className="muted tiny" style={{ marginTop: 16 }}>A weekly class is usually an hour with up to four students of mixed years and subjects. Open any class to change its students, times, seats, courses or price. {CAL.inTerm ? `${s.classes.reduce((n, c) => n + attending(s, c), 0)} students are coming ${CAL.nextWeek ? "next" : "this"} week.` : CAL.holiday}</p>
        </>
      )}
      {open && <ClassDrawer classId={open} onClose={() => setParams({})} />}
      {creating && <ClassModal onClose={() => setCreating(false)} />}
    </div>
  );
}
