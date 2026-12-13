// Shared dialogs: the class drawer, students, families, invoices and tokens.
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { A, CAL, DAYS, HOURS, LEAVE_REASONS, isoDay, yearText, TODAY, WEEK, WEEKDAYS, attending, classLabel, classLength, classesOf, cls, freePermanent, freeThisWeek, fullName, payHint, classPrice, rateFor, rosterCheck, rostered, slot, STUDENT_YEARS, subjectName, subjectsFor, subjectText, useStore, wk } from "./store.jsx";
import { COURSES, WEEKLY_TYPE, clockText, coursesOf, coursesText, defaultHours, defaultSeats, lengthText, primaryType, seniorPrice, toClock, toHours } from "./classKinds.js";
import { Avatar, Btn, Drawer, Icon, IconBtn, LinkBtn, Menu, Modal, Pick1, Picks, Seg, Status, Tabs, money } from "./ui.jsx";

// Who is in a class this week: enrolled, away or one-off.
export function roll(s, c) {
  const w = wk(s, c.id);
  return [
    ...c.enrolled.map((id) => ({ st: s.students[id], kind: w.away.includes(id) ? "away" : "enrolled" })),
    ...w.oneOff.map((id) => ({ st: s.students[id], kind: "oneoff" })),
  ];
}
export const seatsOf = (s, c) => { const w = wk(s, c.id); return { taken: c.enrolled.length - w.away.length, oneOff: w.oneOff.length, away: w.away.length, total: c.cap }; };
const about = (st) => `${yearText(st.year)} · ${subjectText(st.subjects)}`;

export function Confirm({ title, text, confirm, danger, only, onConfirm, onClose }) {
  return (
    <Modal title={title} onClose={onClose} foot={<>{!only && <Btn onClick={onClose}>Keep it</Btn>}<Btn tone={danger ? "danger" : "primary"} onClick={() => { onConfirm(); onClose(); }}>{confirm}</Btn></>}>
      <p>{text}</p>
    </Modal>
  );
}

/** Ask before something that can't be put back: `const [ask, asking] = useConfirm()`, then render `asking`. */
export function useConfirm() {
  const [q, setQ] = useState(null);
  return [setQ, q && <Confirm danger {...q} onClose={() => setQ(null)} />];
}

export function AddStudentModal({ classId, every, onClose }) {
  const { s, act } = useStore();
  const c = cls(s, classId);
  const w = wk(s, classId);
  const [q, setQ] = useState("");
  const [sid, setSid] = useState(null);
  const [mode, setMode] = useState(every || w.missing ? "term" : "week");
  const [pay, setPay] = useState("token");
  const list = Object.values(s.students).filter((st) => !c.enrolled.includes(st.id) && !w.oneOff.includes(st.id) && fullName(st).toLowerCase().includes(q.trim().toLowerCase())).slice(0, 5);
  const st = sid && s.students[sid];
  const fam = st && s.families[st.familyId];
  const hasToken = fam && fam.tokens > 0;
  const own = st ? classesOf(s, st.id).filter((x) => !wk(s, x.id).away.includes(st.id)) : [];
  const how = pay === "token" && !hasToken ? "invoice" : pay;
  const full = mode === "week" ? freeThisWeek(s, c) <= 0 : freePermanent(c) <= 0;
  const add = () => {
    if (mode === "week") act(A.addOneOff(classId, sid, how), `${st.first} added to ${slot(c)} this week`);
    else act(A.enrol(sid, classId), `${st.first} enrolled in ${slot(c)}`);
    onClose();
  };
  return (
    <Modal title="Add a student" sub={classLabel(c)} onClose={onClose} foot={<><Btn onClick={onClose}>Cancel</Btn><Btn tone="primary" disabled={!st} onClick={add}>{full ? "Add anyway" : mode === "week" ? "Add for this week" : "Enrol every week"}</Btn></>}>
      {!w.missing && <div><Seg value={mode} onChange={setMode} options={[{ value: "week", label: CAL.nextWeek ? "Next week only" : "This week only" }, { value: "term", label: "Every week" }]} /></div>}
      {full && <div className="note warn">{mode === "week" ? `All ${c.cap} seats are taken this week.` : `All ${c.cap} permanent seats are taken.`} You can still add them on purpose, which puts {c.cap + 1} in the class.</div>}
      {!st ? (
        <>
          <input className="input" placeholder="Type a student's name" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Student" />
          <div>
            {list.map((x) => (
              <button key={x.id} type="button" className="pal-item" onClick={() => setSid(x.id)}>
                <span className="grow">{fullName(x)}</span>
                <span className="muted tiny">{about(x)} · {s.families[x.familyId].tokens} tokens</span>
              </button>
            ))}
            {list.length === 0 && <p className="muted">No student matches that name.</p>}
          </div>
        </>
      ) : (
        <>
          <div className="row between note">
            <span><b style={{ fontWeight: 600 }}>{fullName(st)}</b> · {about(st)}</span>
            <LinkBtn onClick={() => setSid(null)}>Change</LinkBtn>
          </div>
          {mode === "week" ? (
            <div className="field">How is it covered?
              <div><Seg value={how} onChange={setPay} options={[{ value: "token", label: hasToken ? `A token (${fam.tokens} left)` : "No tokens left" }, { value: "invoice", label: `$${classPrice(c, st.year)} one-off` }, ...own.map((x) => ({ value: x.id, label: `Instead of ${slot(x)}` }))]} /></div>
              {c.day === TODAY && <span className="muted tiny" style={{ fontWeight: 400 }}>Parents can't book a same-day class after 9am. You can.</span>}
            </div>
          ) : (
            <p className="muted">{st.first} goes onto every future roll from the next session. {CAL.sample ? "The rest of the term is added to the family's next invoice." : "Invoice the family for the rest of the term from Money."}</p>
          )}
        </>
      )}
    </Modal>
  );
}

export function PickClassModal({ title, sub, exclude = [], confirm = "Choose", askWeek, allowFull, onPick, onClose }) {
  const { s } = useStore();
  const [pick, setPick] = useState(null);
  const [week, setWeek] = useState("this week");
  return (
    <Modal title={title} sub={sub} onClose={onClose} foot={<><Btn onClick={onClose}>Cancel</Btn><Btn tone="primary" disabled={!pick} onClick={() => { onPick(pick, week); onClose(); }}>{confirm}</Btn></>}>
      {DAYS.filter((d) => s.classes.some((c) => c.day === d.k && !exclude.includes(c.id))).map((d) => (
        <div key={d.k} className="stack-sm" style={{ gap: 6 }}>
          <div className="label">{d.long}</div>
          <div className="row wrap">
            {s.classes.filter((c) => c.day === d.k && !exclude.includes(c.id)).map((c) => {
              const free = freePermanent(c);
              return (
                <button key={c.id} type="button" disabled={free <= 0 && !allowFull} aria-pressed={pick === c.id} onClick={() => setPick(c.id)} className={`btn sm ${pick === c.id ? "primary" : ""}`}>
                  {c.time} · {free > 0 ? `${free} free` : "full"}
                </button>
              );
            })}
          </div>
        </div>
      ))}
      {askWeek && CAL.inTerm && WEEK < CAL.weeks && (
        <label className="field">Starting
          <select className="input" value={week} onChange={(e) => setWeek(e.target.value)}>
            {["this week", ...[1, 2, 3].filter((n) => WEEK + n <= CAL.weeks).map((n) => `week ${WEEK + n}`)].map((v) => <option key={v} value={v}>{v[0].toUpperCase() + v.slice(1)}</option>)}
          </select>
          <span className="muted tiny" style={{ fontWeight: 400 }}>They keep their old class in any week the new one is full.</span>
        </label>
      )}
    </Modal>
  );
}

export function MarkPaidModal({ invoiceId, onClose }) {
  const { s, act } = useStore();
  const inv = s.invoices.find((i) => i.id === invoiceId);
  const [method, setMethod] = useState("Bank transfer");
  return (
    <Modal title={`Mark invoice ${inv.no} paid`} sub={`${s.families[inv.familyId].name} family · ${money(inv.amount)}`} onClose={onClose}
      foot={<><Btn onClick={onClose}>Cancel</Btn><Btn tone="primary" onClick={() => { act(A.markPaid(inv.id, method.toLowerCase()), `Invoice ${inv.no} marked paid`); onClose(); }}>Mark paid</Btn></>}>
      <div className="field">How did they pay?
        <div><Seg value={method} onChange={setMethod} options={["Bank transfer", "Cash", "Card"].map((v) => ({ value: v, label: v }))} /></div>
      </div>
      <p className="muted">{CAL.sample ? "The family gets a receipt by email and in the app, and Xero is updated." : "The app shows it as paid straight away. Payments are not copied to Xero, so record it against the invoice there too."}</p>
    </Modal>
  );
}

// New invoice, or edit one. Discounts are never automatic: the admin adds the line.
export function InvoiceModal({ familyId, invoiceId, onClose }) {
  const { s, act } = useStore();
  const old = invoiceId && s.invoices.find((i) => i.id === invoiceId);
  const [fid, setFid] = useState(old ? old.familyId : familyId || "");
  const [lines, setLines] = useState(old ? old.lines : [{ desc: "", qty: 1, unit: 70 }]);
  const [note, setNote] = useState(old ? old.note : "");
  const [due, setDue] = useState(CAL.sample ? (old && old.due ? old.due : "in 7 days") : old && old.dueIso ? isoDay(old.dueIso) : isoDay(new Date(Date.now() + 7 * 86400000)));
  const total = lines.reduce((n, l) => n + Number(l.qty || 0) * Number(l.unit || 0), 0);
  const clean = lines.filter((l) => l.desc.trim()).map((l) => ({ ...l, qty: Number(l.qty), unit: Number(l.unit) }));
  const ok = fid && clean.length > 0 && total >= 0;
  const set = (i, patch) => setLines(lines.map((l, n) => (n === i ? { ...l, ...patch } : l)));
  const add = (l) => setLines([...lines.filter((x) => x.desc.trim() || lines.length > 1), l]);
  const save = (status) => {
    const body = { familyId: fid, lines: clean, note, due };
    if (old) act(A.saveInvoice({ ...old, ...body, status: status === "send" && old.status === "draft" ? "unpaid" : old.status, term: status === "send" && old.status === "draft" ? "One-off invoice" : old.term, xero: status === "send" ? "synced" : old.xero }), status === "send" && old.status === "draft" ? `Invoice ${old.no} sent` : `Invoice ${old.no} saved`);
    else act(A.saveInvoice({ ...body, status: status === "send" ? "unpaid" : "draft" }), status === "send" ? `Invoice sent to the ${s.families[fid].name} family` : "Draft saved");
    onClose();
  };
  const draft = !old || old.status === "draft";
  return (
    <Modal wide title={old ? `Edit invoice ${old.no}` : "New invoice"} sub={draft ? "Sent by email, shown in the app and copied to Xero" : CAL.sample ? "Changes are copied to Xero" : "The family sees the change in the app. Xero is not changed, so edit it there too"} onClose={onClose}
      foot={<>{draft && <Btn disabled={!ok} onClick={() => save("draft")}>Save as a draft</Btn>}<Btn tone="primary" disabled={!ok} onClick={() => save(draft ? "send" : "keep")}>{draft ? "Send invoice" : "Save changes"}</Btn></>}>
      {!familyId && !old && (
        <label className="field">Family
          <select className="input" value={fid} onChange={(e) => setFid(e.target.value)}>
            <option value="">Choose a family</option>
            {Object.values(s.families).filter((f) => CAL.sample || (f.hasAccount && f.studentIds.length)).sort((a, b) => a.name.localeCompare(b.name)).map((f) => <option key={f.id} value={f.id}>{f.name} ({f.parent})</option>)}
          </select>
        </label>
      )}
      <div className="field">Lines
        <div className="lines">
          {lines.map((l, i) => (
            <div key={i} className="line">
              <input className="input" value={l.desc} onChange={(e) => set(i, { desc: e.target.value })} placeholder="What is it for?" aria-label="Description" />
              <input className="input" type="number" value={l.qty} onChange={(e) => set(i, { qty: e.target.value })} aria-label="Quantity" />
              <input className="input" type="number" value={l.unit} onChange={(e) => set(i, { unit: e.target.value })} aria-label="Price each" />
              <span className="line-total">{money(Number(l.qty || 0) * Number(l.unit || 0))}</span>
              <IconBtn icon="x" label="Remove line" disabled={lines.length === 1} onClick={() => setLines(lines.filter((_, n) => n !== i))} />
            </div>
          ))}
        </div>
        <div className="row wrap" style={{ fontWeight: 400 }}>
          <Btn size="sm" icon="plus" onClick={() => add({ desc: "", qty: 1, unit: 70 })}>Line</Btn>
          <Btn size="sm" onClick={() => add({ desc: "One-off lesson", qty: 1, unit: 70 })}>One-off lesson</Btn>
          <Btn size="sm" onClick={() => add({ desc: "Sibling discount", qty: CAL.nextWeeks, unit: -10, discount: "sibling" })}>Sibling discount</Btn>
          <Btn size="sm" onClick={() => add({ desc: "Second hour discount", qty: CAL.nextWeeks, unit: -10, discount: "second" })}>Second hour discount</Btn>
          <Btn size="sm" onClick={() => add({ desc: "Referral reward", qty: 1, unit: -100, discount: "referral" })}>Referral reward</Btn>
        </div>
      </div>
      <div className="row between" style={{ borderTop: "1px solid var(--line)", paddingTop: 14 }}><span className="label">Total</span><span className="num" style={{ fontSize: 24 }}>{money(total)}</span></div>
      {total < 0 && <div className="note warn">The discounts are bigger than the lessons. Take one off before sending.</div>}
      <div className="row wrap" style={{ alignItems: "flex-start" }}>
        <label className="field" style={{ flex: "0 0 170px" }}>Due
          {CAL.sample ? <select className="input" value={due} onChange={(e) => setDue(e.target.value)}>{[due, "in 7 days", "in 14 days", "Friday 19 Feb"].filter((v, i, a) => a.indexOf(v) === i).map((v) => <option key={v}>{v}</option>)}</select>
            : <input className="input" type="date" value={due} onChange={(e) => setDue(e.target.value)} />}
        </label>
        <label className="field grow">Note for admins only<input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Not shown to the family" /></label>
      </div>
    </Modal>
  );
}

export function InvoiceDrawer({ invoiceId, onClose }) {
  const { s, act, toast } = useStore();
  const [modal, setModal] = useState(null);
  const inv = s.invoices.find((i) => i.id === invoiceId);
  if (!inv) return null;
  const f = s.families[inv.familyId];
  const open = inv.status === "unpaid" || inv.status === "overdue";
  const pdf = () => (CAL.sample ? toast(`Invoice ${inv.no} downloaded as a PDF`) : act(A.invoicePdf(inv.id)));
  return (
    <Drawer label={`Invoice ${inv.no}`} onClose={onClose}>
      <div className="modal-head">
        <div>
          <div className="h2">Invoice {inv.no}</div>
          <div className="muted"><Link to={`/families/${f.id}`} onClick={onClose}>{f.name} family</Link> · {inv.term}</div>
        </div>
        <div className="row" style={{ gap: 2 }}>
          <Menu items={[{ label: "Edit", icon: "edit", run: () => setModal("edit") }, inv.status !== "draft" && { label: "Open the PDF", icon: "download", run: pdf }, { label: "Delete", icon: "trash", danger: true, run: () => setModal("delete") }].filter(Boolean)} />
          <IconBtn icon="x" label="Close" onClick={onClose} />
        </div>
      </div>
      <div className="modal-body" style={{ paddingBottom: 24, gap: 20 }}>
        <div className="row between">
          <span className="num" style={{ fontSize: 34 }}>{money(inv.amount)}</span>
          {inv.status === "paid" ? <Status tone="green">Paid {inv.paidOn}</Status> : inv.status === "draft" ? <Status>Draft</Status> : <Status tone={inv.status === "overdue" ? "red" : "amber"}>{inv.status === "overdue" ? `Overdue ${inv.days} days` : `Due ${inv.due}`}</Status>}
        </div>
        <div className="card" style={{ boxShadow: "none" }}>
          {inv.lines.map((l, i) => (
            <div key={i} className="li" style={{ minHeight: 44 }}>
              <span className="grow">{l.desc}</span>
              <span className="muted tiny">{l.qty} × {money(Math.abs(l.unit))}</span>
              <span style={{ flex: "0 0 70px", textAlign: "right", fontWeight: 600 }} className={l.unit < 0 ? "green" : ""}>{l.unit < 0 ? "−" : ""}{money(Math.abs(l.qty * l.unit))}</span>
            </div>
          ))}
        </div>
        <div className="kv">
          {inv.status === "paid" && <><span>Paid</span><span>{inv.paidOn} by {inv.method}{inv.method === "card" ? " in the app (Stripe)" : ""}</span></>}
          {open && <><span>Due</span><span>{inv.due}</span></>}
          {open && <><span>Reminders</span><span>{inv.reminders ? `${inv.reminders} sent, last ${inv.lastReminder}` : "None yet"}<br /><span className="muted tiny">The app reminds families a week before, on the day, then weekly.</span></span></>}
          {payHint(inv) && <><span>In the app</span><span><span className={payHint(inv).tone} style={{ fontWeight: 600 }}>{payHint(inv).text}</span><br /><span className="muted tiny">{payHint(inv).tip}</span></span></>}
          <span>Xero</span><span>{inv.xero === "synced" ? "In Xero" : <>Not in Xero{open && <> · <LinkBtn onClick={() => act(A.xeroSync([inv.id]), "Sent to Xero")}>Send it now</LinkBtn></>}</>}</span>
          {inv.note && <><span>Admin note</span><span>{inv.note}</span></>}
        </div>
        <div className="row wrap">
          {open && <Btn tone="primary" onClick={() => setModal("pay")}>Mark paid</Btn>}
          {open && s.can.remind && <Btn onClick={() => act(A.remind([inv.id]), "Reminder sent")}>Send a reminder now</Btn>}
          {inv.status === "draft" && <Btn tone="primary" icon="send" onClick={() => act(A.sendDraft(inv.id), `Invoice ${inv.no} sent`)}>Send to the family</Btn>}
          {inv.status !== "draft" && (CAL.sample || inv.xero === "synced") && <Btn icon="download" onClick={pdf}>PDF</Btn>}
        </div>
      </div>
      {modal === "pay" && <MarkPaidModal invoiceId={inv.id} onClose={() => setModal(null)} />}
      {modal === "edit" && <InvoiceModal invoiceId={inv.id} onClose={() => setModal(null)} />}
      {modal === "delete" && <Confirm danger title={`Delete invoice ${inv.no}?`} text={inv.status === "draft" ? "The draft is removed for good. It was never sent to the family." : inv.xero === "synced" ? "The invoice and its PDF are removed for good. The record in Xero is not changed, so void it there too." : "The invoice is removed for good, and the family no longer sees it in the app."} confirm="Delete the invoice" onConfirm={() => { act(A.deleteInvoice(inv.id), `Invoice ${inv.no} deleted`); onClose(); }} onClose={() => setModal(null)} />}
    </Drawer>
  );
}

export function TokensModal({ familyId, onClose }) {
  const { s, act } = useStore();
  const f = s.families[familyId];
  const [mode, setMode] = useState("add");
  const [n, setN] = useState(1);
  const [why, setWhy] = useState("");
  const delta = mode === "add" ? Number(n) : mode === "remove" ? -Number(n) : Number(n) - f.tokens;
  const after = Math.max(0, f.tokens + delta);
  return (
    <Modal title="Adjust lesson tokens" sub={`${f.name} family · ${f.tokens} now`} onClose={onClose}
      foot={<><Btn onClick={onClose}>Cancel</Btn><Btn tone="primary" disabled={!why.trim() || after === f.tokens} onClick={() => { act(A.tokens(familyId, after - f.tokens, why.trim()), `Tokens set to ${after}`); onClose(); }}>Set to {after}</Btn></>}>
      <div><Seg value={mode} onChange={setMode} options={[{ value: "add", label: "Add" }, { value: "remove", label: "Take away" }, { value: "set", label: "Set the total" }]} /></div>
      <label className="field">{mode === "set" ? "New total" : "How many"}<input className="input" type="number" min="0" style={{ width: 120 }} value={n} onChange={(e) => setN(e.target.value)} /></label>
      <label className="field">Why<input className="input" value={why} onChange={(e) => setWhy(e.target.value)} placeholder="Lesson cancelled by us" /></label>
      <p className="muted tiny">A token covers one one-off lesson. Tokens carry across terms and run out at the end of the year. This change goes in the activity log.</p>
    </Modal>
  );
}

export function StudentModal({ familyId, studentId, onClose }) {
  const { s, act } = useStore();
  const old = studentId && s.students[studentId];
  const fam = s.families[familyId];
  const [first, setFirst] = useState(old ? old.first : "");
  const [last, setLast] = useState(old ? old.last : fam.name);
  const [year, setYear] = useState(old ? old.year : 7);
  const [subjects, setSubjects] = useState(old ? old.subjects : ["Maths"]);
  const [school, setSchool] = useState(old ? old.school || "" : "");
  const ok = first.trim() && last.trim() && subjects.length;
  const save = () => {
    act(A.saveStudent({ id: old ? old.id : `${familyId}-${first.trim().toLowerCase()}`, familyId, first: first.trim(), last: last.trim(), year: Number(year), subjects: subjectsFor(year).filter((x) => subjects.includes(x)), school: school.trim() }), old ? `${first.trim()}'s details saved` : `${first.trim()} added`);
    onClose();
  };
  return (
    <Modal title={old ? `Edit ${old.first}` : "Add a student"} sub={`${fam.name} family`} onClose={onClose} foot={<><Btn onClick={onClose}>Cancel</Btn><Btn tone="primary" disabled={!ok} onClick={save}>{old ? "Save" : "Add student"}</Btn></>}>
      <div className="row" style={{ alignItems: "flex-start" }}>
        <label className="field grow">First name<input className="input" value={first} onChange={(e) => setFirst(e.target.value)} /></label>
        <label className="field grow">Last name<input className="input" value={last} onChange={(e) => setLast(e.target.value)} /></label>
      </div>
      <label className="field">School year
        <select className="input" style={{ width: 140 }} value={year} onChange={(e) => { setYear(e.target.value); setSubjects((cur) => cur.filter((x) => subjectsFor(e.target.value).includes(x))); }}>{[...new Set([...STUDENT_YEARS, old && old.year].filter(Boolean))].map((y) => <option key={y} value={y}>Year {y}</option>)}</select>
        <span className="muted tiny" style={{ fontWeight: 400 }}>Years 5 and 6 are ${rateFor(5)} a lesson. Years 7 to 10 are ${rateFor(7)}. Year 11 is priced by its class.</span>
      </label>
      <div className="field">{Number(year) >= 11 ? "Courses" : "Subjects"}<Picks value={subjects} onChange={setSubjects} options={subjectsFor(year)} label={subjectName} /></div>
      <label className="field">School<input className="input" value={school} onChange={(e) => setSchool(e.target.value)} placeholder="Kingsgrove High" /></label>
    </Modal>
  );
}

export function FamilyModal({ familyId, onClose, onSaved }) {
  const { s, act } = useStore();
  const old = familyId && s.families[familyId];
  const [v, setV] = useState(old ? { name: old.name, parent: old.parent, phone: old.phone, email: old.email, suburb: old.suburb || "", p2: old.parent2 || { name: "", phone: "", email: "" } } : { name: "", parent: "", phone: "", email: "", suburb: "", p2: { name: "", phone: "", email: "" } });
  const [second, setSecond] = useState(!!(old && old.parent2));
  const set = (patch) => setV({ ...v, ...patch });
  const id = old ? old.id : v.name.trim().toLowerCase().replace(/[^a-z]/g, "");
  const ok = v.name.trim() && v.parent.trim() && v.phone.trim() && v.email.trim() && (old || !s.families[id]);
  const save = () => {
    const done = act(A.saveFamily({ id, name: v.name.trim(), parent: v.parent.trim(), phone: v.phone.trim(), email: v.email.trim(), suburb: v.suburb.trim(), parent2: second && v.p2.name.trim() ? v.p2 : null }), old ? "Family details saved" : `${v.name.trim()} family created`);
    onClose();
    // The real portal only knows the new family's id once the account exists.
    if (onSaved) Promise.resolve(done).then((out) => { if (CAL.sample) onSaved(id); else if (out && out.id) onSaved(out.id); });
  };
  // A parent signs in with their email, so it stays as it is once the account exists.
  const locked = !!old && !CAL.sample;
  const linked = !!(old && old.parent2 && old.parent2.id);
  const swap = () => set({ parent: v.p2.name, phone: v.p2.phone, email: v.p2.email, p2: { name: v.parent, phone: v.phone, email: v.email } });
  return (
    <Modal title={old ? `Edit the ${old.name} family` : "New family"} sub={old ? "" : "For a family who didn't come through the website form"} onClose={onClose} foot={<><Btn onClick={onClose}>Cancel</Btn><Btn tone="primary" disabled={!ok} onClick={save}>{old ? "Save" : "Create and email a login"}</Btn></>}>
      <label className="field">Family name<input className="input" value={v.name} onChange={(e) => set({ name: e.target.value })} placeholder="Haddad" disabled={!!old} /></label>
      <label className="field">Main parent<input className="input" value={v.parent} onChange={(e) => set({ parent: e.target.value })} placeholder="Mona Haddad" /></label>
      <div className="row" style={{ alignItems: "flex-start" }}>
        <label className="field grow">Phone<input className="input" value={v.phone} onChange={(e) => set({ phone: e.target.value })} /></label>
        <label className="field grow">Email<input className="input" type="email" value={v.email} onChange={(e) => set({ email: e.target.value })} disabled={locked} title={locked ? "A login email can't be changed here" : undefined} /></label>
      </div>
      <label className="field">Suburb<input className="input" style={{ width: 220 }} value={v.suburb} onChange={(e) => set({ suburb: e.target.value })} placeholder="Narwee" /></label>
      {!s.families[id] || old ? null : <div className="note warn">There is already a {v.name.trim()} family.</div>}
      {linked ? <p className="muted">Second parent: {old.parent2.name}, who has their own login.</p> : second ? (
        <>
          <div className="row between"><span className="label">Second parent</span><span className="row" style={{ gap: 14 }}><LinkBtn onClick={swap}>Make them the main parent</LinkBtn><LinkBtn tone="danger" onClick={() => { setSecond(false); set({ p2: { name: "", phone: "", email: "" } }); }}>Unlink</LinkBtn></span></div>
          <input className="input" value={v.p2.name} onChange={(e) => set({ p2: { ...v.p2, name: e.target.value } })} placeholder="Name" aria-label="Second parent name" />
          <div className="row">
            <input className="input" value={v.p2.phone} onChange={(e) => set({ p2: { ...v.p2, phone: e.target.value } })} placeholder="Phone" aria-label="Second parent phone" />
            <input className="input" value={v.p2.email} onChange={(e) => set({ p2: { ...v.p2, email: e.target.value } })} placeholder="Email" aria-label="Second parent email" />
          </div>
        </>
      ) : <div><LinkBtn onClick={() => setSecond(true)}>Link a second parent</LinkBtn></div>}
    </Modal>
  );
}

// Put a student who has no parent login onto a family's account.
export function LinkParentModal({ studentId, onClose }) {
  const { s, act } = useStore();
  const st = s.students[studentId];
  const [q, setQ] = useState("");
  const [pick, setPick] = useState(null);
  const needle = q.trim().toLowerCase();
  const list = Object.values(s.families).filter((f) => f.hasAccount !== false && (!needle || `${f.name} ${f.parent} ${f.email}`.toLowerCase().includes(needle))).sort((a, b) => a.name.localeCompare(b.name)).slice(0, 6);
  const fam = pick && s.families[pick];
  return (
    <Modal title={`Link a parent to ${st.first}`} sub="Pick the family they belong to" onClose={onClose}
      foot={<><Btn onClick={onClose}>Cancel</Btn><Btn tone="primary" disabled={!fam} onClick={() => { act(A.linkParent(studentId, pick), `${st.first} linked to the ${fam.name} family`); onClose(); }}>{fam ? `Link to the ${fam.name} family` : "Link"}</Btn></>}>
      {!fam ? (
        <>
          <input className="input" placeholder="Type a parent's name or email" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Parent" autoFocus />
          <div>
            {list.map((f) => (
              <button key={f.id} type="button" className="pal-item" onClick={() => setPick(f.id)}>
                <span className="grow">{f.parent}</span>
                <span className="muted tiny">{[f.email, f.studentIds.length ? f.studentIds.map((id) => s.students[id].first).join(", ") : "no students yet"].filter(Boolean).join(" · ")}</span>
              </button>
            ))}
            {list.length === 0 && <p className="muted">No parent matches that.</p>}
          </div>
          <p className="muted tiny">If the parent has no login yet, add the family first with New family, then link {st.first} to it.</p>
        </>
      ) : (
        <>
          <div className="row between note">
            <span><b style={{ fontWeight: 600 }}>{fam.parent}</b>{fam.email ? ` · ${fam.email}` : ""}</span>
            <LinkBtn onClick={() => setPick(null)}>Change</LinkBtn>
          </div>
          <p className="muted">{fullName(st)} goes onto {fam.first || fam.parent}'s account. They see {st.first} in the app, and {st.first}'s lessons can go on the family's invoices. {st.first}'s classes don't change.</p>
        </>
      )}
    </Modal>
  );
}

// The sample data counts 4 for 4pm. Real classes carry their own clock times.
const startOf = (c) => c.startTime || toClock(c.hour < 8 ? c.hour + 12 : c.hour);
// What a new class starts from when "Who it's for" changes and the admin hasn't set the field.
const standardHours = (senior, codes) => (!senior ? 1 : codes.length ? defaultHours(codes) : 2);
const standardSeats = (senior) => defaultSeats(senior ? ["stdmath11"] : []);

/**
 * Create or edit a class. Every detail is the admin's to set: day, start and
 * end, who it's for (Years 5 to 10, or any mix of Year 11 and 12 courses),
 * seats, how many it needs to run, its price, name and weekly tutors. A new
 * class starts from Tenacity's standards, which follow "Who it's for" until
 * the admin changes that field.
 */
export function ClassModal({ classId, preset = {}, title, sub, intro, onClose }) {
  const { s, act } = useStore();
  const old = classId && cls(s, classId);
  const dayOptions = CAL.sample ? DAYS : WEEKDAYS;
  const first = { start: old ? startOf(old) : preset.startTime || startOf({ hour: (HOURS[0] || { k: 16 }).k }), courses: old ? coursesOf(old) : preset.courses || [] };
  const firstSenior = old ? Boolean(old.y11) : first.courses.length > 0;
  const [senior, setSenior] = useState(firstSenior);
  const [courses, setCourses] = useState(first.courses);
  const [day, setDay] = useState(old ? old.day : preset.day || (DAYS[0] || dayOptions[0]).k);
  const [start, setStart] = useState(first.start);
  const [end, setEnd] = useState(old && old.endTime ? old.endTime : toClock((toHours(first.start) ?? 16) + (old ? 1 : standardHours(firstSenior, first.courses))));
  const [cap, setCap] = useState(String(old ? old.cap : preset.cap || standardSeats(firstSenior)));
  const [min, setMin] = useState(old && old.min != null ? String(old.min) : "");
  const [price, setPrice] = useState(old && old.price != null ? String(old.price) : "");
  const [name, setName] = useState(old ? old.name : preset.name || "");
  const [tutors, setTutors] = useState(old ? old.tutors : []);
  const [touched, setTouched] = useState({});
  // Who is in it every week. Held here and saved with everything else.
  const [joining, setJoining] = useState([]);
  const [leaving, setLeaving] = useState({});
  const staff = Object.values(s.staff);

  const startH = toHours(start), endH = toHours(end);
  const length = startH !== null && endH !== null && endH > startH ? endH - startH : null;
  // A new class's length and seats follow who it's for, until the admin sets them.
  const follow = (nextSenior, nextCourses) => {
    if (old) return;
    if (!touched.end && startH !== null) setEnd(toClock(startH + standardHours(nextSenior, nextCourses)));
    if (!touched.cap) setCap(String(standardSeats(nextSenior)));
  };
  const chooseSenior = (v) => { setSenior(v); follow(v, courses); };
  const chooseCourses = (next) => { const ordered = [...next].sort((a, b) => order(a) - order(b)); setCourses(ordered); follow(true, ordered); };
  // Moving the start keeps the length.
  const moveStart = (v) => { setStart(v); const h = toHours(v); if (h !== null && length) setEnd(toClock(h + length)); };
  const setLength = (h) => { if (startH === null) return; setEnd(toClock(startH + h)); setTouched((t) => ({ ...t, end: true })); };

  const capN = Number(cap), minN = min.trim() === "" ? null : Number(min), priceN = price.trim() === "" ? null : Number(price);
  const leavers = Object.keys(leaving);
  const rosterChanged = joining.length > 0 || leavers.length > 0;
  const enrolledN = old ? old.enrolled.length - leavers.length + joining.length : 0;
  const problems = [
    startH === null && "Choose when it starts.",
    startH !== null && !length && "It has to end after it starts.",
    senior && !courses.length && "Choose at least one course.",
    (!Number.isInteger(capN) || capN < 1 || capN > 200) && "Seats is a whole number from 1 to 200.",
    Number.isInteger(capN) && capN >= 1 && capN < enrolledN && `${enrolledN} students ${rosterChanged ? "will be" : "are"} enrolled, so it needs at least ${enrolledN} seats. Add seats or take someone out.`,
    ...leavers.filter((sid) => !leaving[sid]).map((sid) => `Choose why ${s.students[sid].first} is leaving.`),
    minN !== null && (!Number.isInteger(minN) || minN < 1 || minN > capN) && "Runs with is a whole number, no more than the seats.",
    priceN !== null && (!Number.isFinite(priceN) || priceN < 0) && "The price is a number of dollars.",
  ].filter(Boolean);
  const hourKey = startH === null ? null : CAL.sample && startH >= 12 ? startH - 12 : startH;
  const clash = !name.trim() && s.classes.find((c) => c.day === day && c.hour === hourKey && (!old || c.id !== old.id));
  const standard = senior ? seniorPrice(courses.length ? courses : ["stdmath11"]) : null;

  const save = () => {
    const id = old ? old.id : `${day}-${start.replace(":", "")}-${Date.now().toString(36)}`;
    const type = senior ? primaryType(courses) : old && !old.y11 && old.type ? old.type : WEEKLY_TYPE;
    const c = { enrolled: [], ...old, id, day, hour: hourKey, time: clockText(start), end: clockText(end), startTime: start, endTime: end, cap: capN, min: minN, price: priceN, name: name.trim(), tutors, type, courses: senior ? courses : [], y11: senior };
    if (old && rosterChanged) {
      const firsts = (ids) => ids.map((sid) => s.students[sid].first);
      const said = [joining.length && `${andList(firsts(joining))} enrolled`, leavers.length && `${andList(firsts(leavers))} removed`].filter(Boolean).join(". ");
      act(A.editClass(c, { leave: leavers.map((sid) => ({ sid, reason: leaving[sid] })), enrol: joining }), `Class saved. ${said}`);
    } else act(A.saveClass(c), old ? "Class saved" : "Class created");
    onClose();
  };
  return (
    <Modal wide title={title || (old ? `Edit ${slot(old)}` : "New class")} sub={sub || (old ? "Changes apply from this week on. A new day or start time moves every future roll." : "Set it up however this class needs to run.")} onClose={onClose}
      foot={<><Btn onClick={onClose}>Cancel</Btn><Btn tone="primary" disabled={problems.length > 0} onClick={save}>{old ? "Save" : "Create class"}</Btn></>}>
      {intro}
      <div className="field">Who it's for
        <Seg value={senior ? "senior" : "weekly"} onChange={(v) => chooseSenior(v === "senior")} options={[{ value: "weekly", label: "Years 5 to 10" }, { value: "senior", label: "Year 11 or 12" }]} />
        <span className="muted tiny" style={{ fontWeight: 400 }}>{senior ? "A senior class sits outside the 64 weekly seats. The app shows it to students taking any course it covers, and the website doesn't list it." : "Students of any year and subject can share it. It counts towards the 64 weekly seats and families can book it on the website."}</span>
      </div>
      {senior && [11, 12].map((y) => {
        const opts = COURSES.filter((c) => c.year === y);
        return (
          <div key={y} className="field">Year {y}
            <Picks value={opts.filter((o) => courses.includes(o.code)).map((o) => o.chip)} options={opts.map((o) => o.chip)}
              onChange={(chips) => chooseCourses([...courses.filter((code) => !opts.some((o) => o.code === code)), ...opts.filter((o) => chips.includes(o.chip)).map((o) => o.code)])} />
          </div>
        );
      })}
      <div className="row wrap" style={{ alignItems: "flex-start" }}>
        <label className="field grow">Day<select className="input" value={day} onChange={(e) => setDay(e.target.value)}>{dayOptions.map((d) => <option key={d.k} value={d.k}>{d.long}</option>)}</select></label>
        <label className="field" style={{ flex: "1 1 120px" }}>Starts<input className="input" type="time" step="300" value={start} onChange={(e) => moveStart(e.target.value)} /></label>
        <label className="field" style={{ flex: "1 1 120px" }}>Ends<input className="input" type="time" step="300" value={end} onChange={(e) => { setEnd(e.target.value); setTouched((t) => ({ ...t, end: true })); }} /></label>
      </div>
      <div className="row wrap" style={{ gap: 8, marginTop: -4 }}>
        {[1, 1.5, 2].map((h) => <button key={h} type="button" aria-pressed={length === h} className={`btn sm ${length === h ? "primary" : ""}`} onClick={() => setLength(h)}>{lengthText(h)}</button>)}
        <span className="muted tiny">{length ? `Runs ${lengthText(length)}, ${clockText(start)} to ${clockText(end)}` : ""}</span>
      </div>
      <div className="row wrap" style={{ alignItems: "flex-start" }}>
        <label className="field" style={{ flex: "1 1 110px" }}>Seats<input className="input" type="number" min="1" max="200" value={cap} onChange={(e) => { setCap(e.target.value); setTouched((t) => ({ ...t, cap: true })); }} /></label>
        <label className="field" style={{ flex: "1 1 110px" }}>Runs with<input className="input" type="number" min="1" value={min} placeholder="2" onChange={(e) => setMin(e.target.value)} /><span className="muted tiny" style={{ fontWeight: 400 }}>Students it needs. The app tells families how many more.</span></label>
        <label className="field" style={{ flex: "1 1 150px" }}>Price per lesson<input className="input" type="number" min="0" step="any" value={price} placeholder={standard != null ? `$${standard}` : "By year"} onChange={(e) => setPrice(e.target.value)} /><span className="muted tiny" style={{ fontWeight: 400 }}>{standard != null ? `Empty charges the standard $${standard}.` : "Empty charges $60 for Years 5–6, $70 for Years 7–10."}</span></label>
      </div>
      <label className="field">Name, if it needs one<input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder={senior && courses.length ? coursesText(courses) : "Leave empty for a normal class"} /></label>
      <div className="field">Tutors every week<Picks value={tutors.map((t) => s.staff[t].name)} onChange={(names) => setTutors(staff.filter((t) => names.includes(t.name)).map((t) => t.id))} options={staff.map((t) => t.name)} /></div>
      {old && <RosterField c={old} cap={Number.isInteger(capN) ? capN : old.cap} joining={joining} setJoining={setJoining} leaving={leaving} setLeaving={setLeaving} />}
      {clash &&<div className="note warn">{classLabel(clash)} also starts then. Give this one a name so the two are easy to tell apart.</div>}
      {problems.length > 0 && <div className="note warn">{problems.join(" ")}</div>}
    </Modal>
  );
}
const order = (code) => { const i = COURSES.findIndex((c) => c.code === code); return i < 0 ? COURSES.length : i; };
const andList = (names) => (names.length <= 1 ? names[0] || "" : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`);

/**
 * The class form's students: who is in the class every week. Enrolments and
 * removals wait for the form's Save. A student's own details (name, year,
 * subjects, school) open in their own dialog and save there.
 */
function RosterField({ c, cap, joining, setJoining, leaving, setLeaving }) {
  const { s } = useStore();
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState(null);
  const count = c.enrolled.length - Object.keys(leaving).length + joining.length;
  const found = q.trim() ? Object.values(s.students).filter((st) => !c.enrolled.includes(st.id) && !joining.includes(st.id) && fullName(st).toLowerCase().includes(q.trim().toLowerCase())).slice(0, 5) : [];
  const leave = (sid) => setLeaving({ ...leaving, [sid]: "" });
  const keep = (sid) => { const next = { ...leaving }; delete next[sid]; setLeaving(next); };
  const details = (sid) => <LinkBtn onClick={() => setEditing(sid)}>Edit details</LinkBtn>;
  return (
    <div className="field">
      <span>Students every week <span className="muted" style={{ fontWeight: 400 }}>{count} of {cap} seats</span></span>
      <div>
        {c.enrolled.length + joining.length === 0 && <p className="muted" style={{ fontWeight: 400 }}>Nobody is enrolled yet.</p>}
        {c.enrolled.map((sid) => {
          const st = s.students[sid];
          const out = sid in leaving;
          const last = classesOf(s, sid).length === 1;
          return (
            <div key={sid} className="li wrap" style={{ padding: "8px 0", fontWeight: 400, alignItems: "flex-start" }}>
              <Avatar name={fullName(st)} size={30} />
              <div className="grow">
                <span className={out ? "muted" : ""}>{out ? <s>{fullName(st)}</s> : fullName(st)}</span>
                <div className="muted tiny">{about(st)}</div>
                {out && (
                  <div className="stack-sm" style={{ marginTop: 8, gap: 6 }}>
                    <span className="tiny">Why are they leaving?{last ? ` This is ${st.first}'s only class, so they leave Tenacity.` : ""}</span>
                    <Pick1 value={leaving[sid]} onChange={(reason) => setLeaving({ ...leaving, [sid]: reason })} options={LEAVE_REASONS} />
                  </div>
                )}
              </div>
              {out ? <LinkBtn onClick={() => keep(sid)}>Keep</LinkBtn> : <>{details(sid)}<LinkBtn tone="danger" onClick={() => leave(sid)}>Remove</LinkBtn></>}
            </div>
          );
        })}
        {joining.map((sid) => {
          const st = s.students[sid];
          return (
            <div key={sid} className="li wrap" style={{ padding: "8px 0", fontWeight: 400 }}>
              <Avatar name={fullName(st)} size={30} />
              <div className="grow">{fullName(st)} <Status tone="green">New</Status><div className="muted tiny">{about(st)}</div></div>
              {details(sid)}
              <LinkBtn onClick={() => setJoining(joining.filter((x) => x !== sid))}>Undo</LinkBtn>
            </div>
          );
        })}
      </div>
      <input className="input" placeholder="Enrol a student: type their name" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Enrol a student" />
      {q.trim() && (
        <div style={{ fontWeight: 400 }}>
          {found.map((st) => (
            <button key={st.id} type="button" className="pal-item" onClick={() => { setJoining([...joining, st.id]); setQ(""); }}>
              <span className="grow">{fullName(st)}</span>
              <span className="muted tiny">{about(st)}</span>
            </button>
          ))}
          {found.length === 0 && <p className="muted">No student matches that name. Add new students from their family page.</p>}
        </div>
      )}
      <span className="muted tiny" style={{ fontWeight: 400 }}>Enrolled students go onto every future roll, and removed ones come off it, when you save. To move someone to another class, use Swap class in the class's Every week tab.</span>
      {editing && <StudentModal familyId={s.students[editing].familyId} studentId={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

// The line under a class's day and time: its name, the courses it covers, its seats and its own price.
function classFacts(c) {
  const courses = c.y11 ? coursesOf(c) : [];
  const covers = courses.length ? coursesText(courses) : "";
  return [c.name, covers !== c.name ? covers : "", `${c.enrolled.length} of ${c.cap} seats taken every week`, Number.isFinite(c.price) ? `$${c.price} a lesson` : ""].filter(Boolean);
}

function ThisWeek({ c, onAdd }) {
  const { s, act } = useStore();
  const w = wk(s, c.id);
  const people = roll(s, c);
  const chk = rosterCheck(s, c);
  const free = freeThisWeek(s, c);
  if (w.missing) return <div className="note">{CAL.inTerm ? "There is no roll for this class this week. Make the rolls in Settings, under Terms." : `No classes this week. ${CAL.holiday}`}</div>;
  if (w.cancelled) return <div className="stack-sm"><div className="note warn">{s.can.sessionNotify ? "Cancelled this week. Families and tutors were told, and each family got a token." : "Cancelled this week. Each family got a token, and the app shows the class as cancelled."}</div><div><LinkBtn onClick={() => act(A.restoreSession(c.id), "Session is back on")}>Put it back on</LinkBtn></div></div>;
  return (
    <>
      <div className="table4">
        {people.map(({ st, kind }) => (
          <div key={st.id} className={`chair ${kind}`}>
            <Avatar name={fullName(st)} />
            <span>{st.first}</span>
            <small>{kind === "away" ? "Away" : kind === "oneoff" ? "One-off" : st.year ? `Year ${st.year}` : ""}</small>
          </div>
        ))}
        {Array.from({ length: Math.max(0, c.cap - people.length) }, (_, i) => (
          <button key={i} type="button" className="chair free" onClick={onAdd}>
            <span className="avatar"><Icon name="plus" size={16} /></span>
            <span>Free seat</span>
            <small>Add a student</small>
          </button>
        ))}
      </div>
      <div className="kv">
        <span>{CAL.nextWeek ? "Next week" : "This week"}</span><span>{attending(s, c)} coming, {free > 0 ? `${free} free` : "full"}</span>
        <span>Tutors</span>
        <span>
          {rostered(s, c).map((t) => `${s.staff[t].name} (${s.staff[t].role})`).join(", ") || "Nobody rostered"}
          {(chk.kind === "over" || chk.kind === "under") && <div style={{ marginTop: 6 }}><Status tone={chk.kind === "under" ? "red" : "amber"}>{chk.text}</Status></div>}
        </span>
      </div>
      <div>
        {people.length === 0 && <p className="muted">Nobody is coming this week.</p>}
        {people.map(({ st, kind }) => (
          <div key={st.id} className="li" style={{ padding: "10px 0" }}>
            <div className="grow">
              <Link to={`/families/${st.familyId}`}>{fullName(st)}</Link>
              <div className="muted tiny">{about(st)}{kind === "away" ? " · away, token given" : kind === "oneoff" ? " · this week only" : ""}</div>
            </div>
            {kind === "enrolled" && <LinkBtn onClick={() => act(A.markAway(c.id, st.id), `${st.first} marked away. Token given`)}>Mark away</LinkBtn>}
            {kind === "away" && <LinkBtn onClick={() => act(A.undoAway(c.id, st.id), `${st.first} is coming after all`)}>Undo away</LinkBtn>}
            {kind === "oneoff" && <LinkBtn onClick={() => act(A.removeOneOff(c.id, st.id), `${st.first} removed from this week`)}>Remove</LinkBtn>}
          </div>
        ))}
      </div>
      <div><Btn tone="primary" icon="plus" onClick={onAdd}>Add a student</Btn></div>
    </>
  );
}

// Taking a student out of a class for good. Asks why, so nobody is removed by a stray click.
export function LeaveModal({ st, classId, onClose }) {
  const { s, act } = useStore();
  const [reason, setReason] = useState("");
  const c = cls(s, classId);
  const last = classesOf(s, st.id).length === 1;
  return (
    <Modal title={`Remove ${st.first} from ${slot(c)}?`} sub={last ? `This is ${st.first}'s only class, so they are leaving Tenacity` : `${st.first} keeps their other class`} onClose={onClose}
      foot={<><Btn onClick={onClose}>Cancel</Btn><Btn tone="danger" disabled={!reason} onClick={() => { act(A.unenrol(st.id, classId, reason), `${st.first} removed from ${slot(c)}`); onClose(); }}>Remove</Btn></>}>
      <div className="field">Why are they leaving this class?
        <Pick1 value={reason} onChange={setReason} options={LEAVE_REASONS} />
      </div>
      <p className="muted tiny">{st.first} comes off every future roll and the seat opens up. A family that leaves mid-term pays for the lessons attended, so adjust their invoice if needed. The reason feeds the Students report.</p>
    </Modal>
  );
}

function EveryWeek({ c, onAdd }) {
  const { s, act } = useStore();
  const [moving, setMoving] = useState(null);
  const [leaving, setLeaving] = useState(null);
  const [editing, setEditing] = useState(null);
  const [ask, asking] = useConfirm();
  const waiting = s.waitlist.filter((x) => x.classId === c.id && (x.status === "active" || x.status === "offered"));
  const free = freePermanent(c);
  return (
    <>
      <div>
        <div className="label" style={{ marginBottom: 2 }}>Enrolled, {c.enrolled.length} of {c.cap}</div>
        {c.enrolled.length === 0 && <p className="muted">Nobody is enrolled in this class yet.</p>}
        {c.enrolled.map((id) => {
          const st = s.students[id];
          return (
            <div key={id} className="li" style={{ padding: "10px 0" }}>
              <Avatar name={fullName(st)} size={30} />
              <div className="grow"><Link to={`/families/${st.familyId}`}>{fullName(st)}</Link><div className="muted tiny">{about(st)}</div></div>
              <LinkBtn onClick={() => setEditing(id)}>Edit details</LinkBtn>
              <LinkBtn onClick={() => setMoving(id)}>Swap class</LinkBtn>
              <LinkBtn tone="danger" onClick={() => setLeaving(id)}>Remove</LinkBtn>
            </div>
          );
        })}
        <div style={{ marginTop: 8 }}><Btn icon="plus" onClick={onAdd}>Enrol a student</Btn></div>
      </div>
      <div>
        <div className="label" style={{ marginBottom: 2 }}>Tutors</div>
        {c.tutors.map((t) => <div key={t} className="li" style={{ padding: "10px 0" }}><Avatar one name={s.staff[t].name} size={30} /><span className="grow">{s.staff[t].name}<span className="muted"> · {s.staff[t].role}</span></span></div>)}
        {c.tutors.length === 0 && <p className="muted">Nobody is rostered. An empty class needs no tutor.</p>}
      </div>
      <div>
        <div className="label" style={{ marginBottom: 2 }}>Waitlist</div>
        {waiting.length === 0 && <p className="muted">Nobody is waiting to swap into this class.</p>}
        {waiting.map((x) => {
          const st = s.students[x.studentId];
          return (
            <div key={x.id} className="li wrap" style={{ padding: "10px 0" }}>
              <div className="grow"><Link to={`/families/${st.familyId}`}>{fullName(st)}</Link><div className="muted tiny">Since {x.added}{x.from ? ` · now in ${slot(cls(s, x.from))}` : ""}{x.status === "offered" ? ` · offered, holds until ${x.expires}` : ""}</div></div>
              {x.status === "active" && free > 0 && <LinkBtn onClick={() => act(A.waitOffer(x.id), "Seat offered. The family has been told")}>Offer the seat</LinkBtn>}
              {free > 0 && <LinkBtn onClick={() => act(A.waitPromote(x.id), `${st.first} moved into ${slot(c)}`)}>Move them in</LinkBtn>}
              <LinkBtn tone="danger" onClick={() => ask({ title: `Take ${st.first} off the waitlist?`, text: `${st.first} loses their place in the queue for ${slot(c)}.`, confirm: "Take off", onConfirm: () => act(A.waitRemove(x.id), "Taken off the waitlist") })}>Take off</LinkBtn>
            </div>
          );
        })}
      </div>
      {asking}
      {leaving && <LeaveModal st={s.students[leaving]} classId={c.id} onClose={() => setLeaving(null)} />}
      {editing && <StudentModal familyId={s.students[editing].familyId} studentId={editing} onClose={() => setEditing(null)} />}
      {moving && <PickClassModal askWeek title={`Swap ${s.students[moving].first} to another class`} sub={`From ${slot(c)}`} exclude={classesOf(s, moving).map((x) => x.id)} confirm="Swap" onClose={() => setMoving(null)} onPick={(to, week) => act(A.move(moving, c.id, to, week), `${s.students[moving].first} swapped to ${slot(cls(s, to))}`)} />}
    </>
  );
}

// Correct who came to a class that has already been held.
function RollModal({ c, r, term, onClose }) {
  const { act } = useStore();
  const booked = r.people.filter((p) => p.booked), told = r.people.filter((p) => !p.booked);
  const [here, setHere] = useState(() => Object.fromEntries(booked.map((p) => [p.id, p.here])));
  const changed = booked.some((p) => here[p.id] !== p.here);
  return (
    <Modal title={`Week ${r.week}, ${r.date}`} sub={[slot(c), term].filter(Boolean).join(" · ")} onClose={onClose}
      foot={<><Btn onClick={onClose}>Cancel</Btn><Btn tone="primary" disabled={r.marked && !changed} onClick={() => { act(A.fixRoll(c.id, r, here), `Week ${r.week} roll saved`); onClose(); }}>Save the roll</Btn></>}>
      {!r.marked && <div className="note warn">The tutor never marked this roll. Saving it records the roll as marked by you.</div>}
      <div>
        {booked.map((p) => (
          <div key={p.id} className="li" style={{ padding: "8px 0" }}>
            <span className="grow">{p.name}{p.oneOff && <span className="muted"> (one-off)</span>}</span>
            <Seg value={here[p.id] ? "here" : "away"} onChange={(v) => setHere({ ...here, [p.id]: v === "here" })} options={[{ value: "here", label: "Here" }, { value: "away", label: "Away" }]} />
          </div>
        ))}
        {told.map((p) => <div key={p.id} className="li muted" style={{ padding: "8px 0" }}><span className="grow">{p.name}</span><span className="tiny">Reported away before the class</span></div>)}
      </div>
      <p className="muted tiny">This corrects the record of who came. Tokens and invoices stay as they are.</p>
    </Modal>
  );
}

// The rolls already held, newest first: this term's, or any earlier term's.
function HeldWeeks({ c }) {
  const { s, more } = useStore();
  const terms = s.rollTerms || [];
  const [termId, setTermId] = useState(s.rollTerm || (terms[0] ? terms[0].id : ""));
  const [fix, setFix] = useState(null);
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  const current = termId === s.rollTerm;
  const rolls = current ? s.rolls[c.id] || [] : ((s.oldRolls || {})[c.id] || {})[termId];
  const have = Boolean(rolls);
  // An earlier term's rolls are read the first time it is picked.
  useEffect(() => {
    if (have || !termId || !more) return undefined;
    let gone = false;
    setFailed(false);
    more.rolls(c.id, termId).then((ok) => { if (!gone && !ok) setFailed(true); });
    return () => { gone = true; };
  }, [c.id, termId, have, more, tries]);
  const term = terms.find((t) => t.id === termId);
  const open = fix && rolls ? rolls.find((r) => r.id === fix) : null;
  return (
    <div>
      {terms.length > 1 && (
        <select className="input" style={{ width: 200, marginBottom: 4 }} value={termId} onChange={(e) => setTermId(e.target.value)} aria-label="Term">
          {terms.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
        </select>
      )}
      {!rolls && (failed ? <p className="muted">The rolls couldn't be read. <LinkBtn onClick={() => setTries(tries + 1)}>Try again</LinkBtn></p> : <p className="muted">Reading the rolls…</p>)}
      {rolls && rolls.length === 0 && <p className="muted">{current ? "No class has been held yet this term." : `This class has no rolls for ${term ? term.label : "that term"}.`}</p>}
      {(rolls || []).map((r) => (
        <div key={r.id} className="li wrap" style={{ padding: "12px 0", alignItems: "flex-start" }}>
          <span style={{ flex: "0 0 96px" }}><b style={{ fontWeight: 700 }}>Week {r.week}</b><div className="muted tiny">{r.date}</div></span>
          <span className="grow">
            {r.cancelled ? <span className="muted">Cancelled</span> : r.people.map((p, i) => <span key={p.id} className={p.here ? "" : "muted"}>{i > 0 && ", "}{p.here ? p.first : <s>{p.first}</s>}{p.oneOff && <span className="muted"> (one-off)</span>}</span>)}
            {!r.cancelled && r.people.length === 0 && <span className="muted">Nobody on the roll</span>}
            {!r.cancelled && <div className="muted tiny">{r.people.filter((p) => p.here).length} came{r.marked ? "" : " · roll not marked by the tutor"}{r.gone ? ` · ${r.gone} more who ${r.gone === 1 ? "has" : "have"} since left Tenacity` : ""}</div>}
          </span>
          {!r.cancelled && r.people.some((p) => p.booked) && <LinkBtn onClick={() => setFix(r.id)}>Change</LinkBtn>}
        </div>
      ))}
      <p className="muted tiny">Tutors mark the roll in the app. Use Change to correct who came.</p>
      {open && <RollModal c={c} r={open} term={term ? term.label : ""} onClose={() => setFix(null)} />}
    </div>
  );
}

function PastWeeks({ c }) {
  const { s, toast } = useStore();
  const d = DAYS.find((x) => x.k === c.day);
  const weeks = Array.from({ length: WEEK - 1 }, (_, i) => WEEK - 1 - i);
  return (
    <div>
      {weeks.map((n) => {
        const marks = c.enrolled.map((id) => ({ st: s.students[id], here: s.students[id].att.length ? s.students[id].att[5 + n] !== 0 : true }));
        return (
          <div key={n} className="li wrap" style={{ padding: "12px 0", alignItems: "flex-start" }}>
            <span style={{ flex: "0 0 96px" }}><b style={{ fontWeight: 700 }}>Week {n}</b><div className="muted tiny">{d.short} {d.date - (WEEK - n) * 7 + (d.date - (WEEK - n) * 7 < 1 ? 31 : 0)} {d.date - (WEEK - n) * 7 < 1 ? "Jan" : "Feb"}</div></span>
            <span className="grow">{marks.map(({ st, here }, i) => <span key={st.id} className={here ? "" : "muted"}>{i > 0 && ", "}{here ? st.first : <s>{st.first}</s>}</span>)}{marks.length === 0 && <span className="muted">No roll</span>}<div className="muted tiny">{marks.filter((m) => m.here).length} of {marks.length} came</div></span>
            <LinkBtn onClick={() => toast("Roll opened for editing")}>Edit roll</LinkBtn>
          </div>
        );
      })}
      <p className="muted tiny">Rolls are made for the whole term when a term is set up. Remake them in Settings, under Terms.</p>
    </div>
  );
}

export function ClassDrawer({ classId, onClose }) {
  const { s, act } = useStore();
  const c = cls(s, classId);
  const w = c ? wk(s, c.id) : {};
  const [tab, setTab] = useState(w.missing ? "every" : "week");
  const [modal, setModal] = useState(null);
  if (!c) return null;
  const waiting = s.waitlist.filter((x) => x.classId === c.id && (x.status === "active" || x.status === "offered")).length;
  return (
    <Drawer label={classLabel(c)} onClose={onClose}>
      <div className="modal-head">
        <div>
          <div className="h2">{slot(c)}{c.end && classLength(c) !== 1 ? ` to ${c.end}` : ""}</div>
          <div className="muted">{classFacts(c).join(" · ")}</div>
        </div>
        <div className="row" style={{ gap: 2 }}>
          <Btn size="sm" icon="edit" onClick={() => setModal("edit")}>Edit class</Btn>
          <Menu items={[!w.cancelled && !w.missing && { label: CAL.nextWeek ? "Cancel next week's session" : "Cancel this week's session", icon: "ban", run: () => setModal("cancel") }, { label: "Delete class", icon: "trash", danger: true, run: () => setModal("delete") }]} />
          <IconBtn icon="x" label="Close" onClick={onClose} />
        </div>
      </div>
      <div className="modal-body" style={{ paddingBottom: 24, gap: 20 }}>
        <Tabs value={tab} onChange={setTab} options={[["week", CAL.nextWeek ? "Next week" : "This week"], ["every", `Every week${waiting ? ` · ${waiting} waiting` : ""}`], ["past", "Past weeks"]]} />
        {tab === "week" && <ThisWeek c={c} onAdd={() => setModal("add")} />}
        {tab === "every" && <EveryWeek c={c} onAdd={() => setModal("enrol")} />}
        {tab === "past" && (s.rolls ? <HeldWeeks c={c} /> : <PastWeeks c={c} />)}
      </div>
      {modal === "add" && <AddStudentModal classId={c.id} onClose={() => setModal(null)} />}
      {modal === "enrol" && <AddStudentModal every classId={c.id} onClose={() => setModal(null)} />}
      {modal === "edit" && <ClassModal classId={c.id} onClose={() => setModal(null)} />}
      {modal === "cancel" && (
        <Confirm title={CAL.nextWeek ? "Cancel next week's session?" : "Cancel this week's session?"} text={s.can.sessionNotify ? `${attending(s, c)} ${attending(s, c) === 1 ? "family is" : "families are"} told by app and email, and each gets a token. The tutors are told in the app. Anyone who can't be reached is named afterwards, so you know who to call.` : `Each family coming gets a token and the app shows the class as cancelled. Nobody is messaged, so let the ${attending(s, c)} ${attending(s, c) === 1 ? "family" : "families"} and the tutors know.`}
          confirm="Cancel the session" onConfirm={() => act(A.cancelSession(c.id), `${slot(c)} cancelled`)} onClose={() => setModal(null)} />
      )}
      {modal === "delete" && (
        <Confirm danger title={`Delete ${slot(c)}?`} text={c.enrolled.length ? `${c.enrolled.length} ${c.enrolled.length === 1 ? "student loses their" : "students lose their"} seat and the class comes off every future roll. Swap them to another class first if they are staying.` : "The class comes off every future roll. Past rolls are kept."}
          confirm="Delete the class" onConfirm={() => { act(A.deleteClass(c.id), `${slot(c)} deleted`); onClose(); }} onClose={() => setModal(null)} />
      )}
    </Drawer>
  );
}
export const SessionDrawer = ClassDrawer;
