import { useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { A, CAL, CLOSE_REASONS, DAYS, HOURS, SUBJECTS, YEARS, cls, enrolAmount, freePermanent, slot, subjectText, useStore } from "../store.jsx";
import { Confirm, PickClassModal, useConfirm } from "../dialogs.jsx";
import { Avatar, Btn, Empty, Icon, LinkBtn, Menu, Modal, Pick1, Picks, Seats, Seg, Status, downloadCsv, money } from "../ui.jsx";

const STATUS = {
  new: { tone: "", label: "New" },
  called: { tone: "", label: "Called" },
  trial: { tone: "amber", label: "Trial booked" },
  enrolled: { tone: "green", label: "Enrolled" },
  accepted: { tone: "green", label: "Enrolled" },
  closed: { tone: "", label: "Not going ahead" },
  archived: { tone: "", label: "Archived" },
};
const OPEN = ["new", "called", "trial"];
const LEAD_STATUS = ["new", "called", "trial", "enrolled", "closed"];
const statusOf = (q) => (q.emailFailed && q.status === "new" ? { tone: "red", label: "Not emailed" } : STATUS[q.status]);
const kindOf = (q) => (q.kind === "lead" ? "Enquiry" : "Enrolment form");
const yr = (q) => (q.year ? `Year ${q.year}` : "Year not given");
const FORM_LINK = "https://www.tenacitytutoring.com/register";
// Opens the admin's own email with the enrolment form link, ready to send.
const formEmail = (q) => `mailto:${q.email}?subject=${encodeURIComponent("Your Tenacity Tutoring enrolment form")}&body=${encodeURIComponent(`Hi,\n\nThanks for getting in touch with Tenacity Tutoring. To enrol, fill in this short form and we'll confirm the class with you:\n${FORM_LINK}\n\n${CAL.me}\nTenacity Tutoring`)}`;

function Notes({ q }) {
  const { act } = useStore();
  const [text, setText] = useState("");
  const add = () => {
    if (!text.trim()) return;
    act(A.queue(q.id, (x) => ({ notes: [...x.notes, { by: CAL.me, when: "Just now", text: text.trim() }] })), "Note saved");
    setText("");
  };
  return (
    <div className="stack-sm">
      <h3 className="h2">Notes</h3>
      {q.notes.map((n, i) => <div key={i} className="note">{n.text}<div className="tiny muted">{n.by}, {n.when}</div></div>)}
      <div className="row">
        <input className="input" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} placeholder="What did the family say?" aria-label="Add a note" />
        <Btn onClick={add} disabled={!text.trim()}>Save</Btn>
      </div>
    </div>
  );
}

function Wants({ q }) {
  const { s, act } = useStore();
  const [adding, setAdding] = useState(false);
  const setWant = (i, patch, msg) => act(A.queue(q.id, (x) => ({ wants: x.wants.map((w, n) => (n === i ? { ...w, ...patch } : w)) })), msg);
  return (
    <div className="stack-sm">
      <div className="row between"><h3 className="h2">Classes asked for</h3><LinkBtn onClick={() => setAdding(true)}>Add a class</LinkBtn></div>
      <div className="card">
        {q.wants.length === 0 && <div className="li muted">No class chosen yet. Add one before accepting.</div>}
        {q.wants.map((w, i) => {
          const c = cls(s, w.classId);
          const free = freePermanent(c);
          const stuck = free <= 0 && !w.over;
          const others = s.classes.filter((x) => x.id !== c.id && freePermanent(x) > 0 && !q.wants.some((y) => y.classId === x.id) && (x.day === c.day || x.hour === c.hour)).slice(0, 3);
          return (
            <div key={w.classId} className="li wrap">
              <span className="grow" style={{ fontWeight: 600 }}>{slot(c)}</span>
              <Seats taken={c.enrolled.length} total={c.cap} />
              <span style={{ flex: "0 0 110px", textAlign: "right" }}>{w.over ? <Status tone="amber">Adding a {c.cap + 1}th</Status> : free > 0 ? <span className="muted">{free} free</span> : <Status tone="red">Full</Status>}</span>
              <LinkBtn tone="danger" onClick={() => act(A.queue(q.id, (x) => ({ wants: x.wants.filter((_, n) => n !== i) })), "Class removed")}>Remove</LinkBtn>
              {stuck && (
                <div style={{ flex: "1 1 100%" }} className="stack-sm">
                  <span className="muted tiny">This class is full. Offer {q.student} a class with room, or add them anyway:</span>
                  <div className="row wrap">
                    {others.map((x) => <Btn key={x.id} size="sm" onClick={() => setWant(i, { classId: x.id }, `Changed to ${slot(x)}`)}>{slot(x)}</Btn>)}
                    <Btn size="sm" onClick={() => setWant(i, { over: true }, `${q.student} will be the ${c.cap + 1}th in the class`)}>Add anyway</Btn>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
      {CAL.sample && <div className="kv">
        <span>First invoice</span>
        <span>
          <b style={{ fontWeight: 700 }}>{money(enrolAmount(q))}</b><span className="muted"> · 7 lessons a class for the rest of term, first lesson free</span>
          {q.wants.length > 1 && <label className="row" style={{ cursor: "pointer", marginTop: 6 }}><input type="checkbox" className="check" checked={!!q.discount} onChange={(e) => act(A.queue(q.id, { discount: e.target.checked }))} />Apply the second hour discount, $10 an hour off</label>}
        </span>
      </div>}
      {adding && <PickClassModal title={`Add a class for ${q.student}`} exclude={q.wants.map((w) => w.classId)} confirm="Add" onClose={() => setAdding(false)} onPick={(cid) => act(A.queue(q.id, (x) => ({ wants: [...x.wants, { classId: cid }] })), `${slot(cls(s, cid))} added`)} />}
    </div>
  );
}

// The emergency contact as its three parts. The sample forms carry it as one line: "Name (relation), phone".
const contactOf = (q) => {
  if (q.emergencyName !== undefined) return { emergencyName: q.emergencyName, emergencyRelation: q.emergencyRelation || "", emergencyPhone: q.emergencyPhone || "" };
  const [, name = "", relation = "", phone = ""] = String(q.emergency || "").match(/^(.*?)(?: \((.*?)\))?(?:, (.*))?$/) || [];
  return { emergencyName: name, emergencyRelation: relation, emergencyPhone: phone };
};
const contactLine = (v) => [v.emergencyName.trim() && `${v.emergencyName.trim()}${v.emergencyRelation.trim() ? ` (${v.emergencyRelation.trim()})` : ""}`, v.emergencyPhone.trim()].filter(Boolean).join(", ");

function EditForm({ q, onClose }) {
  const { act } = useStore();
  const [v, setV] = useState({ student: q.student, year: q.year, subjects: q.subjects, school: q.school, allergies: q.allergies, leave: q.leave, ...contactOf(q), carer: q.carer, phone: q.phone, email: q.email });
  const set = (patch) => setV({ ...v, ...patch });
  return (
    <Modal title="Edit the form" sub="Fix anything the parent got wrong before you accept" onClose={onClose} foot={<><Btn onClick={onClose}>Cancel</Btn><Btn tone="primary" disabled={!v.student.trim() || !v.subjects.length} onClick={() => { act(A.queue(q.id, { ...v, year: Number(v.year), emergency: contactLine(v) }), "Form saved"); onClose(); }}>Save</Btn></>}>
      <div className="row" style={{ alignItems: "flex-start" }}>
        <label className="field grow">Student<input className="input" value={v.student} onChange={(e) => set({ student: e.target.value })} /></label>
        <label className="field" style={{ flex: "0 0 120px" }}>Year<select className="input" value={v.year} onChange={(e) => set({ year: e.target.value })}>{[...new Set([...YEARS, Number(q.year)].filter(Boolean))].map((y) => <option key={y} value={y}>Year {y}</option>)}</select></label>
      </div>
      <div className="field">Subjects<Picks value={v.subjects} onChange={(x) => set({ subjects: SUBJECTS.filter((k) => x.includes(k)) })} options={SUBJECTS} /></div>
      <label className="field">School<input className="input" value={v.school} onChange={(e) => set({ school: e.target.value })} /></label>
      <label className="field">Allergies<input className="input" value={v.allergies} onChange={(e) => set({ allergies: e.target.value })} placeholder="None" /></label>
      <label className="row" style={{ cursor: "pointer" }}><input type="checkbox" className="check" checked={v.leave} onChange={(e) => set({ leave: e.target.checked })} />May leave on their own after class</label>
      <div className="row" style={{ alignItems: "flex-start" }}>
        <label className="field grow">Emergency contact<input className="input" value={v.emergencyName} onChange={(e) => set({ emergencyName: e.target.value })} placeholder="Name" /></label>
        <label className="field" style={{ flex: "0 0 130px" }}>Relation<input className="input" value={v.emergencyRelation} onChange={(e) => set({ emergencyRelation: e.target.value })} placeholder="Aunt" /></label>
        <label className="field" style={{ flex: "0 0 150px" }}>Their phone<input className="input" value={v.emergencyPhone} onChange={(e) => set({ emergencyPhone: e.target.value })} /></label>
      </div>
      <div className="row" style={{ alignItems: "flex-start" }}>
        <label className="field grow">Parent<input className="input" value={v.carer} onChange={(e) => set({ carer: e.target.value })} /></label>
        <label className="field grow">Phone<input className="input" value={v.phone} onChange={(e) => set({ phone: e.target.value })} /></label>
      </div>
      <label className="field">Email<input className="input" value={v.email} onChange={(e) => set({ email: e.target.value })} /></label>
    </Modal>
  );
}

function CloseModal({ q, onClose }) {
  const { act } = useStore();
  const [reason, setReason] = useState("");
  return (
    <Modal title="Close as not going ahead" sub={`${q.carer} · it moves to Closed and can be put back`} onClose={onClose}
      foot={<><Btn onClick={onClose}>Cancel</Btn><Btn tone="primary" disabled={!reason} onClick={() => { act(A.closeLead(q.id, reason), "Closed as not going ahead"); onClose(); }}>Close it</Btn></>}>
      <div className="field">Why isn't it going ahead?<Pick1 value={reason} onChange={setReason} options={CLOSE_REASONS} /></div>
      <p className="muted tiny">The reason feeds the New families report, so you can see what loses families.</p>
    </Modal>
  );
}

// What the family did on the website before they got in touch.
function Journey({ q }) {
  const { toast } = useStore();
  const j = q.journey;
  if (!j) return null;
  return (
    <div className="stack-sm">
      <div className="row between"><h3 className="h2">Before they got in touch</h3><LinkBtn onClick={() => toast("Opens the recording of their visit")}>Watch the visit</LinkBtn></div>
      <div className="kv">
        <span>Found us through</span><span>{j.source}</span>
        <span>Visits</span><span>{j.visits} on a {j.device.toLowerCase()}, {j.time} on the last one</span>
        <span>Looked at</span><span>{j.steps.join(" → ")}</span>
        {j.stuck && <><span>Got stuck at</span><span className="amber" style={{ fontWeight: 500 }}>{j.stuck}</span></>}
      </div>
    </div>
  );
}

function Detail({ q }) {
  const { s, act, toast } = useStore();
  const go = useNavigate();
  const [modal, setModal] = useState(null);
  const st = statusOf(q);
  const lead = q.kind === "lead";
  const open = OPEN.includes(q.status);
  const blocked = !lead && (q.wants.length === 0 || q.wants.some((w) => !w.over && freePermanent(cls(s, w.classId)) <= 0));
  const famId = q.familyId || String(q.family || "").toLowerCase();
  const accepted = q.status === "accepted" || (!lead && q.status === "enrolled");
  const menu = [
    !lead && open && { label: "Edit the form", icon: "edit", run: () => setModal("edit") },
    !lead && open && { label: "Archive", icon: "archive", run: () => act(A.queue(q.id, { status: "archived" }), "Archived. Find it under Closed") },
    { label: "Delete for good", icon: "trash", danger: true, run: () => setModal("delete") },
  ];

  return (
    <section className="card">
      <div className="card-head wrap" style={{ alignItems: "flex-start" }}>
        <div className="row" style={{ gap: 14 }}>
          <Avatar name={q.carer} size={48} />
          <div>
            <h2 className="h2" style={{ fontSize: 22 }}>{q.carer}</h2>
            <div className="muted">{kindOf(q)} · {q.student}, {yr(q)} · {q.when}</div>
          </div>
        </div>
        <div className="row wrap">
          {open && q.status === "new" && <Btn onClick={() => act(A.queue(q.id, { status: "called" }), "Marked as called")}>Mark as called</Btn>}
          {open && lead && <Btn onClick={() => setModal("trial")}>{q.trial ? "Change the trial" : "Book a free trial"}</Btn>}
          {open && lead && (CAL.sample ? <Btn tone="primary" onClick={() => toast(`Enrolment form emailed to ${q.carer}`)}>Send the enrolment form</Btn> : q.email && <a className="btn primary" href={formEmail(q)}>Email the enrolment form</a>)}
          {open && !lead && <Btn tone="primary" disabled={blocked} onClick={() => setModal("accept")}>Accept and email the family</Btn>}
          {!open && !accepted && <Btn icon="history" onClick={() => act(A.queue(q.id, { status: "new" }), "Back in the queue")}>Put back in the queue</Btn>}
          {accepted && s.families[famId] && <Link className="btn" to={`/families/${famId}`}>Open the {q.family} family</Link>}
          <Menu items={menu} />
        </div>
      </div>
      <div className="pad stack" style={{ borderTop: "1px solid var(--line)", gap: 20 }}>
        {q.emailFailed && q.status === "new" && <div className="note warn">The enquiry email never arrived, so nobody has replied yet. Call this family first.</div>}
        {open && !lead && q.status === "new" && <div className="note">Phone the parent before accepting. Accepting creates their app login, adds {q.student} to every future roll and emails the family.</div>}
        {open && blocked && q.wants.length > 0 && <div className="note warn">One class is full. Choose another class, or add {q.student} anyway, before accepting.</div>}
        {lead && q.status === "trial" && (
          <div className="note row between wrap">
            <span><b style={{ fontWeight: 700 }}>How did the free trial go?</b> {q.trial}.{q.outcome ? ` Last marked: ${q.outcome.toLowerCase()}.` : ""}</span>
            <span className="row wrap">
              <Btn size="sm" onClick={() => { act(A.queue(q.id, { outcome: "Enrolling" }), CAL.sample ? "Marked as enrolling" : "Marked as enrolling. Email them the enrolment form"); if (CAL.sample) toast(`Enrolment form emailed to ${q.carer}`); }}>Enrolling</Btn>
              <Btn size="sm" onClick={() => act(A.queue(q.id, { outcome: "Still deciding" }), "Marked as still deciding")}>Still deciding</Btn>
              <Btn size="sm" onClick={() => setModal("close")}>Not going ahead</Btn>
            </span>
          </div>
        )}
        {accepted && <div className="note">{CAL.sample ? `${q.student} ${q.family} is enrolled. The family has been emailed their app login and first invoice.` : <>{q.student} is enrolled and the family has been emailed. {s.families[famId] ? <Link to={`/families/${famId}`}>Send their first invoice from the family page.</Link> : "Send their first invoice from the family page."}</>}</div>}
        <div className="kv">
          <span>Status</span>
          <span>{lead ? (
            <select className="input" style={{ width: 190, height: 34 }} value={q.status} onChange={(e) => act(A.queue(q.id, { status: e.target.value }), `Marked as ${STATUS[e.target.value].label.toLowerCase()}`)} aria-label="Status">
              {LEAD_STATUS.map((k) => <option key={k} value={k}>{STATUS[k].label}</option>)}
            </select>
          ) : <Status tone={st.tone}>{st.label}</Status>}</span>
          <span>Phone</span>{q.phone ? <a className="row" style={{ gap: 6 }} href={`tel:${q.phone.replace(/\s/g, "")}`}><Icon name="phone" size={14} />{q.phone}</a> : <span className="muted">Not given</span>}
          <span>Email</span><a href={`mailto:${q.email}`}>{q.email}</a>
          {lead && <><span>Asked about</span><span>{subjectText(q.asked)}, {yr(q)}</span></>}
          {lead && <><span>Days that suit</span><span>{q.days || "Not given"}</span></>}
          {q.heard && <><span>Heard about us</span><span>{q.heard}</span></>}
          {q.referredBy && s.families[q.referredBy] && <><span>Referred by</span><Link to={`/families/${q.referredBy}`}>{s.families[q.referredBy].name} family</Link></>}
          {q.trial && <><span>Free trial</span><span>{q.trial}{q.outcome ? ` · ${q.outcome.toLowerCase()}` : ""}</span></>}
          {q.closeReason && !open && <><span>Didn't go ahead</span><span>{q.closeReason}</span></>}
        </div>
        <Journey q={q} />
        {lead ? (
          <div className="stack-sm"><h3 className="h2">Message</h3><p>{q.message}</p></div>
        ) : (
          <>
            <div className="stack-sm">
              <h3 className="h2">About {q.student}</h3>
              <div className="kv">
                <span>Year and subjects</span><span>{yr(q)} · {subjectText(q.subjects)}</span>
                <span>School</span><span>{q.school || "Not given"}</span>
                <span>Born</span><span>{q.dob || "Not given"}</span>
                <span>After class</span><span>{q.leave ? "May leave on their own" : "A parent collects"}</span>
                <span>Allergies</span><span>{q.allergies || "None listed"}</span>
                <span>Emergency contact</span><span>{q.emergency || "Not given"}</span>
                {q.info && <><span>From the parent</span><span>{q.info}</span></>}
              </div>
            </div>
            {open && <Wants q={q} />}
          </>
        )}
        <Notes q={q} />
      </div>
      {open && (
        <div className="card-foot">
          <span className="muted tiny">Not a fit, or they changed their mind?</span>
          <LinkBtn tone="danger" onClick={() => setModal("close")}>Close as not going ahead</LinkBtn>
        </div>
      )}
      {modal === "trial" && <PickClassModal title="Book a free trial" sub={`${q.carer} · ${yr(q)} ${(q.asked || []).join(" and ")}. The first lesson is free and shows us their level.`} confirm="Book the trial" onClose={() => setModal(null)}
        onPick={(cid) => act(A.queue(q.id, { status: "trial", trial: `${slot(cls(s, cid))}, next week` }), CAL.sample ? "Trial booked. Family emailed" : "Trial booked. Let the family know the day and time")} />}
      {modal === "edit" && <EditForm q={q} onClose={() => setModal(null)} />}
      {modal === "close" && <CloseModal q={q} onClose={() => setModal(null)} />}
      {modal === "accept" && <Confirm title={`Accept ${q.student} ${q.family}?`} text={`${q.carer} gets an app login and a welcome email now, and ${q.student} goes into ${q.wants.length === 1 ? slot(cls(s, q.wants[0].classId)) : `${q.wants.length} classes`} and onto every future roll.`} confirm="Accept and email" onConfirm={() => act(A.acceptEnrolment(q.id), `${q.student} ${q.family} accepted. Family emailed`)} onClose={() => setModal(null)} />}
      {modal === "delete" && <Confirm danger title="Delete this for good?" text="It disappears from the portal and can't be brought back. Archive it instead if you might need it." confirm="Delete" onConfirm={() => { act(A.deleteQueue(q.id), "Deleted"); go("/new"); }} onClose={() => setModal(null)} />}
    </section>
  );
}

function Referrals() {
  const { s, act } = useStore();
  const [ask, asking] = useConfirm();
  const [show, setShow] = useState("all");
  const owed = s.referrals.filter((r) => r.status === "successful" && r.reward === "owed");
  const list = show === "owed" ? owed : s.referrals;
  const tone = { pending: "", successful: "green", rejected: "" };
  return (
    <div className="stack-sm">
      <div className="row between wrap">
        <Seg value={show} onChange={setShow} options={[{ value: "all", label: "All" }, { value: "owed", label: "Reward owed", count: owed.length }]} />
        <span className="muted tiny">The referring family gets $100 off their next term. The new family's reward is their free first lesson.</span>
      </div>
      <section className="card">
        <div className="li th"><span style={{ flex: "1 1 160px" }}>New family</span><span style={{ flex: "1 1 160px" }}>Referred by</span><span className="hide-sm" style={{ flex: "0 0 110px" }}>When</span><span style={{ flex: "0 0 110px" }}>Status</span><span style={{ flex: "1 1 240px", textAlign: "right" }}>Reward</span></div>
        {list.length === 0 && <Empty good title="No rewards owed">Every successful referral has had its $100 taken off.</Empty>}
        {list.map((r) => (
          <div key={r.id} className="li wrap">
            <span style={{ flex: "1 1 160px", fontWeight: 700 }}>{r.familyId && s.families[r.familyId] ? <Link to={`/families/${r.familyId}`}>{r.family}</Link> : r.family}</span>
            <span style={{ flex: "1 1 160px" }}><Link to={`/families/${r.by}`}>{s.families[r.by].name} family</Link></span>
            <span className="hide-sm muted" style={{ flex: "0 0 110px" }}>{r.when}</span>
            <span style={{ flex: "0 0 110px" }}><Status tone={tone[r.status]}>{r.status[0].toUpperCase() + r.status.slice(1)}</Status></span>
            <span className="row wrap" style={{ flex: "1 1 240px", justifyContent: "flex-end", gap: 14 }}>
              {r.status === "pending" && <><LinkBtn onClick={() => act(A.referral(r.id, { status: "successful", reward: "owed" }), "Marked successful. $100 is owed")}>Mark successful</LinkBtn><LinkBtn tone="danger" onClick={() => ask({ title: "Reject this referral?", text: "The family who referred them gets no reward for it.", confirm: "Reject", onConfirm: () => act(A.referral(r.id, { status: "rejected" }), "Referral rejected") })}>Reject</LinkBtn></>}
              {r.status === "successful" && r.reward === "owed" && <><Status tone="amber">$100 owed</Status><LinkBtn onClick={() => act(A.referral(r.id, { reward: "applied" }), "Reward ticked off")}>Tick off as applied</LinkBtn></>}
              {r.status === "successful" && r.reward === "applied" && <span className="muted">$100 applied</span>}
              {r.status !== "pending" && <LinkBtn tone="quiet" onClick={() => act(A.referral(r.id, { status: "pending", reward: "" }), "Back to pending")}>Back to pending</LinkBtn>}
            </span>
          </div>
        ))}
      </section>
      {asking}
    </div>
  );
}

const canDo = (y, d) => !y.days || /any/i.test(y.days) || y.days.toLowerCase().includes(d.short.toLowerCase());

function OpenGroup({ course, students, onClose }) {
  const { s, act } = useStore();
  const ext = /extension/i.test(course);
  const tally = DAYS.map((d) => ({ d, n: students.filter((y) => canDo(y, d)).length })).sort((a, b) => b.n - a.n);
  const [day, setDay] = useState(tally[0].d.k);
  const [hour, setHour] = useState(CAL.sample ? 6 : (HOURS[HOURS.length - 1] || { k: 18 }).k);
  const d = DAYS.find((x) => x.k === day), h = HOURS.find((x) => x.k === hour);
  const fit = students.filter((y) => canDo(y, d));
  const id = `y11-${course.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  return (
    <Modal title={`Open a Year 11 ${course} group`} sub={`${students.length} interested. Up to 8 students with 2 tutors`} onClose={onClose}
      foot={<><Btn onClick={onClose}>Cancel</Btn><Btn tone="primary" onClick={() => { act(A.saveClass({ id, day, hour, time: h.time, cap: 8, y11: true, name: `Year 11 ${course}`, tutors: [], enrolled: [] }), `Year 11 ${course} opened on ${d.long} ${h.time}`); onClose(); }}>Create the class</Btn></>}>
      <div className="field">Day
        <div className="row wrap" style={{ gap: 8 }}>{tally.map(({ d: x, n }) => <button key={x.k} type="button" aria-pressed={day === x.k} className={`btn sm ${day === x.k ? "primary" : ""}`} onClick={() => setDay(x.k)}>{x.long} · {n} can</button>)}</div>
      </div>
      <label className="field">Starts at
        <select className="input" style={{ width: 140 }} value={hour} onChange={(e) => setHour(Number(e.target.value))}>{HOURS.map((x) => <option key={x.k} value={x.k}>{x.time}</option>)}</select>
        <span className="muted tiny" style={{ fontWeight: 400 }}>{ext ? "Extension 1 runs for 1.5 hours at $100 a lesson." : "Runs for 2 hours at $130 a lesson."}</span>
      </label>
      <div className="note">{fit.length} of {students.length} can do {d.long}{fit.length ? ` (${fit.map((y) => y.student.replace(/\.$/, "")).join(", ")})` : ""}.{fit.length < students.length ? ` The others (${students.filter((y) => !fit.includes(y)).map((y) => y.student.replace(/\.$/, "")).join(", ")}) gave different days.` : ""}</div>
      <p className="muted tiny">This creates an empty class on the timetable. Roster two tutors from Roster and pay, then enrol each student from their family page.{s.classes.some((c) => c.id === id) ? " A group for this course already exists; this replaces its day and time." : ""}</p>
    </Modal>
  );
}

function Year11() {
  const { s, act, toast } = useStore();
  const [course, setCourse] = useState("");
  const [school, setSchool] = useState("");
  const [archived, setArchived] = useState(false);
  const [open, setOpen] = useState(null);
  const [group, setGroup] = useState(null);
  const live = s.y11.filter((y) => !y.archived);
  const courses = [...new Set(live.flatMap((y) => y.courses))].sort();
  const schools = [...new Set(live.map((y) => y.school).filter(Boolean))].sort();
  const list = s.y11.filter((y) => y.archived === archived && (!course || y.courses.includes(course)) && (!school || y.school === school));
  const max = Math.max(1, ...courses.map((c) => live.filter((y) => y.courses.includes(c)).length));
  return (
    <div className="cols">
      <div className="stack-sm">
        <div className="row wrap">
          <select className="input" style={{ width: 220 }} value={course} onChange={(e) => setCourse(e.target.value)} aria-label="Course"><option value="">All courses</option>{courses.map((c) => <option key={c}>{c}</option>)}</select>
          <select className="input" style={{ width: 200 }} value={school} onChange={(e) => setSchool(e.target.value)} aria-label="School"><option value="">All schools</option>{schools.map((c) => <option key={c}>{c}</option>)}</select>
          <label className="row" style={{ cursor: "pointer", fontWeight: 600 }}><input type="checkbox" className="check" checked={archived} onChange={(e) => setArchived(e.target.checked)} />Archived</label>
          <span className="grow" />
          <Btn icon="download" onClick={() => { downloadCsv("year-11-interest", [["Student", "Courses", "School", "Parent", "Phone", "Email", "Days that suit", "Note", "Registered", "Archived"], ...list.map((y) => [y.student, y.courses.join("; "), y.school, y.parent, y.phone, y.email, y.days, y.note, y.when, y.archived ? "Yes" : ""])]); toast("Year 11 registrations downloaded as a spreadsheet"); }}>Export</Btn>
        </div>
        <section className="card">
          {list.length === 0 && <Empty title="No registrations match">Clear the filters to see them all.</Empty>}
          {list.map((y) => (
            <div key={y.id}>
              <button type="button" className="li click wrap" onClick={() => setOpen(open === y.id ? null : y.id)} aria-expanded={open === y.id}>
                <span style={{ flex: "1 1 150px", fontWeight: 700 }}>{y.student}{y.ours && <span className="muted" style={{ fontWeight: 500 }}> · already with us</span>}</span>
                <span style={{ flex: "2 1 220px" }}>{y.courses.join(", ")}</span>
                <span className="hide-sm muted" style={{ flex: "1 1 150px" }}>{y.school}</span>
                <span className="muted tiny" style={{ flex: "0 0 60px", textAlign: "right" }}>{y.when}</span>
              </button>
              {open === y.id && (
                <div className="pad" style={{ background: "var(--surface-2)", borderTop: "1px solid var(--line)" }}>
                  <div className="kv">
                    <span>Parent</span><span>{y.parent}</span>
                    <span>Phone</span><span>{y.phone ? <a href={`tel:${y.phone.replace(/\s/g, "")}`}>{y.phone}</a> : "Not given"}</span>
                    <span>Email</span><a href={`mailto:${y.email}`}>{y.email}</a>
                    <span>Days that suit</span><span>{y.days || "Not given"}</span>
                    {y.note && <><span>From the parent</span><span>{y.note}</span></>}
                  </div>
                  <div style={{ marginTop: 12 }}><LinkBtn onClick={() => act(A.y11(y.id, { archived: !y.archived }), y.archived ? "Restored" : "Archived")}>{y.archived ? "Restore" : "Archive"}</LinkBtn></div>
                </div>
              )}
            </div>
          ))}
        </section>
      </div>
      <section>
        <div className="section-head"><h2 className="h2">Demand</h2><span className="muted tiny">{live.length} students</span></div>
        <div className="card pad stack-sm">
          {courses.map((c) => { const n = live.filter((y) => y.courses.includes(c)).length; return <div key={c} className="row"><span style={{ flex: "0 0 170px", fontWeight: 500 }}>{c}</span><div className="meter grow"><i style={{ width: `${(n / max) * 100}%` }} /></div><span className="muted" style={{ flex: "0 0 20px", textAlign: "right" }}>{n}</span></div>; })}
          <p className="muted tiny" style={{ marginTop: 6 }}>A Year 11 group takes up to 8 students with 2 tutors. Use this to decide which groups can open.</p>
          <div className="label" style={{ marginTop: 6 }}>By school</div>
          {schools.map((c) => <div key={c} className="row between"><span>{c}</span><span className="muted">{live.filter((y) => y.school === c).length}</span></div>)}
        </div>
        <div className="section-head" style={{ marginTop: 24 }}><h2 className="h2">Groups that could open</h2></div>
        <div className="card">
          {courses.map((c) => {
            const who = live.filter((y) => y.courses.includes(c));
            const best = DAYS.map((d) => ({ d, n: who.filter((y) => canDo(y, d)).length })).sort((a, b) => b.n - a.n)[0];
            const made = s.classes.find((x) => x.name === `Year 11 ${c}`);
            return (
              <div key={c} className="li wrap">
                <div className="grow"><span style={{ fontWeight: 600 }}>{c}</span><div className="muted tiny">{who.length} interested · {best.n} can do {best.d.long}s</div></div>
                {made ? <Link to={`/classes?c=${made.id}`}>{slot(made)}</Link> : who.length >= 3 ? <Btn size="sm" onClick={() => setGroup(c)}>Open a group</Btn> : <span className="muted tiny">Needs {3 - who.length} more</span>}
              </div>
            );
          })}
        </div>
        <p className="muted tiny" style={{ marginTop: 10 }}>A group is worth opening from 3 students. That number is a placeholder until the Year 11 format is settled.</p>
        {group && <OpenGroup course={group} students={live.filter((y) => y.courses.includes(group))} onClose={() => setGroup(null)} />}
      </section>
    </div>
  );
}

export default function NewFamilies() {
  const { id } = useParams();
  const go = useNavigate();
  const { s } = useStore();
  const [params] = useSearchParams();
  const [show, setShow] = useState(params.get("tab") || "waiting");
  const [q, setQ] = useState("");
  const [kind, setKind] = useState("all");
  const waiting = s.queue.filter((x) => OPEN.includes(x.status));
  const closed = s.queue.filter((x) => !OPEN.includes(x.status));
  const needle = q.trim().toLowerCase();
  const list = (show === "closed" ? closed : waiting).filter((x) => (kind === "all" || x.kind === kind) && (!needle || (x.carer + x.family + x.student + x.phone + x.email).toLowerCase().includes(needle)));
  const cur = s.queue.find((x) => x.id === id) || list[0];

  return (
    <div className="page">
      <div className="page-head">
        <h1 className="h1">New families</h1>
        <Seg value={show} onChange={(v) => { setShow(v); go("/new"); }} options={[{ value: "waiting", label: "Waiting", count: waiting.length }, { value: "closed", label: "Closed" }, { value: "referrals", label: "Referrals", count: s.referrals.filter((r) => r.status === "pending" || r.reward === "owed").length }, { value: "y11", label: "Year 11 interest", count: s.y11.filter((y) => !y.archived).length }]} />
      </div>
      {show === "y11" && <Year11 />}
      {show === "referrals" && <Referrals />}
      {(show === "waiting" || show === "closed") && (
        <div className="cols list-detail">
          <div className="stack-sm">
            <div className="row">
              <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, phone or email" aria-label="Search" />
              <select className="input" style={{ flex: "0 0 132px" }} value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Kind"><option value="all">Everything</option><option value="lead">Enquiries</option><option value="enrolment">Forms</option></select>
            </div>
            <section className="card">
              {list.length === 0 && <Empty good={show === "waiting" && !needle} title={show === "waiting" ? "Nobody is waiting" : "Nothing here"}>New enquiries and enrolment forms from the website land here.</Empty>}
              {list.map((x) => {
                const st = statusOf(x);
                return (
                  <Link key={x.id} to={`/new/${x.id}`} className={`li click ${cur && cur.id === x.id ? "sel" : ""}`} aria-current={cur && cur.id === x.id ? "true" : undefined}>
                    <Avatar name={x.carer} size={36} />
                    <span className="grow" style={{ minWidth: 0 }}><span style={{ fontWeight: 700 }}>{x.carer}</span><span className="muted tiny" style={{ display: "block", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{kindOf(x)} · {yr(x)} · {x.when}</span></span>
                    <Status tone={st.tone}>{st.label}</Status>
                  </Link>
                );
              })}
            </section>
          </div>
          {cur ? <Detail key={cur.id} q={cur} /> : <div className="card"><Empty title="The queue is empty">When a family enquires or fills in the form, it shows up here.</Empty></div>}
        </div>
      )}
    </div>
  );
}
