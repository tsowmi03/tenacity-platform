import { useState } from "react";
import { Link, Navigate, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { A, CAL, SUBJECTS, YEARS, byNewest, checkIn, classesOf, cls, enrolmentsOf, fullName, openedText, owing, rewardsOwed, slot, subjectText, takesSubject, termAmount, toCheckOn, tutorNames, tutorOf, useStore, wk } from "../store.jsx";
import { FamilyModal, InvoiceDrawer, InvoiceModal, LeaveModal, LinkParentModal, PickClassModal, StudentModal, TokensModal, useConfirm } from "../dialogs.jsx";
import { Avatar, Btn, Empty, Icon, LinkBtn, Menu, Modal, Seg, Status, Tabs, money } from "../ui.jsx";

const cap = (t) => t[0].toUpperCase() + t.slice(1);

function StudentList() {
  const { s } = useStore();
  const [q, setQ] = useState("");
  const [year, setYear] = useState("");
  const [subject, setSubject] = useState("All");
  const all = Object.values(s.students).sort((a, b) => a.first.localeCompare(b.first));
  const needle = q.trim().toLowerCase();
  const list = all.filter((st) => (!year || (year === "none" ? classesOf(s, st.id).length === 0 : st.year === Number(year))) && (subject === "All" || takesSubject(st.subjects, subject)) && (!needle || fullName(st).toLowerCase().includes(needle)));
  return (
    <>
      <div className="row wrap" style={{ marginBottom: 14 }}>
        <input className="input" style={{ width: 240 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter by name" aria-label="Filter students" />
        <select className="input" style={{ width: 150 }} value={year} onChange={(e) => setYear(e.target.value)} aria-label="Year">
          <option value="">All years</option>
          {YEARS.map((y) => <option key={y} value={y}>Year {y}</option>)}
          <option value="none">Not in a class</option>
        </select>
        <Seg value={subject} onChange={setSubject} options={["All", ...SUBJECTS].map((v) => ({ value: v, label: v }))} />
        <span className="muted tiny">{list.length} of {all.length}</span>
      </div>
      <section className="card">
        <div className="li th"><span style={{ flex: "1 1 200px", paddingLeft: 44 }}>Student</span><span style={{ flex: "0 0 70px" }}>Year</span><span className="hide-sm" style={{ flex: "0 0 160px" }}>Subjects</span><span className="hide-sm" style={{ flex: "1 1 240px" }}>Classes</span></div>
        {list.length === 0 && <Empty title="No student matches">Try a different name or clear the filters.</Empty>}
        {list.map((st) => (
          <Link key={st.id} to={`/families/${st.familyId}`} className="li click">
            <span className="row" style={{ flex: "1 1 200px", minWidth: 0, gap: 12 }}><Avatar name={fullName(st)} /><span style={{ fontWeight: 700 }}>{fullName(st)}</span></span>
            <span style={{ flex: "0 0 70px" }} className="muted">{st.year}</span>
            <span className="hide-sm" style={{ flex: "0 0 160px" }}>{subjectText(st.subjects)}</span>
            <span className="hide-sm muted" style={{ flex: "1 1 240px" }}>{classesOf(s, st.id).map(slot).join(", ") || "Not in a class"}</span>
          </Link>
        ))}
      </section>
    </>
  );
}

export function Families() {
  const { s, act } = useStore();
  const go = useNavigate();
  const [params] = useSearchParams();
  const [q, setQ] = useState("");
  const [view, setView] = useState("families");
  const [show, setShow] = useState(params.get("show") || "all");
  const quiet = toCheckOn(s);
  const why = Object.fromEntries(quiet.map((x) => [x.f.id, x.why]));
  const held = Object.values(s.families).filter((f) => f.tokens);
  const [creating, setCreating] = useState(false);
  const all = Object.values(s.families).sort((a, b) => a.name.localeCompare(b.name));
  const needle = q.trim().toLowerCase();
  const list = all.filter((f) => {
    if (show === "owing" && !owing(s, f.id)) return false;
    if (show === "tokens" && !f.tokens) return false;
    if (show === "out" && enrolmentsOf(s, f.id).length) return false;
    if (show === "check" && !why[f.id]) return false;
    return !needle || (f.name + f.parent + f.phone + f.email + f.studentIds.map((id) => s.students[id].first).join(" ")).toLowerCase().includes(needle);
  });
  return (
    <div className="page">
      <div className="page-head">
        <h1 className="h1">Families <span className="muted">{all.filter((f) => !f.former).length} families, {Object.keys(s.students).length} students</span></h1>
        <div className="row wrap" style={{ gap: 12 }}>
          <Seg value={view} onChange={setView} options={[{ value: "families", label: "Families" }, { value: "students", label: "Students" }]} />
          <Btn tone="primary" icon="plus" onClick={() => setCreating(true)}>New family</Btn>
        </div>
      </div>
      {view === "students" ? <StudentList /> : (
        <>
          <div className="row wrap" style={{ marginBottom: 14 }}>
            <input className="input" style={{ width: 260 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter by name, phone or email" aria-label="Filter families" />
            <Seg value={show} onChange={setShow} options={[{ value: "all", label: "All" }, { value: "owing", label: "Owing", count: all.filter((f) => owing(s, f.id)).length }, { value: "tokens", label: "Has tokens" }, { value: "out", label: "Not in a class", count: all.filter((f) => !enrolmentsOf(s, f.id).length).length }, { value: "check", label: "To check on", count: quiet.length }]} />
          </div>
          {show === "tokens" && held.length > 0 && (
            <div className="note row between wrap" style={{ marginBottom: 14 }}>
              <span>{held.length} families hold {held.reduce((n, f) => n + f.tokens, 0)} tokens. Tokens carry across terms and run out on 31 December.</span>
              {s.can.remind && <Btn size="sm" onClick={() => act(A.remindTokens(held.map((f) => f.id)), "Families reminded in the app")}>Remind them to use them</Btn>}
            </div>
          )}
          {show === "check" && <p className="muted" style={{ margin: "0 0 14px" }}>Families with two or more signs of drifting: {s.can.appActivity ? "quiet in the app, " : ""}missing lessons, behind on an invoice, or unhappy in the survey. A call now is cheaper than a lost seat.</p>}
          <section className="card">
            <div className="li th">
              <span style={{ flex: "1 1 220px", paddingLeft: 44 }}>Family</span><span className="hide-sm" style={{ flex: "1 1 220px" }}>{show === "check" ? "Why" : "Students"}</span><span className="hide-sm" style={{ flex: "0 0 70px", textAlign: "right" }}>Tokens</span><span style={{ flex: "0 0 120px", textAlign: "right" }}>Owing</span>
            </div>
            {list.length === 0 && <Empty title="No family matches">Try a different name or clear the filter.</Empty>}
            {list.map((f) => (
              <Link key={f.id} to={`/families/${f.id}`} className="li click">
                <span className="row" style={{ flex: "1 1 220px", minWidth: 0, gap: 12 }}><Avatar name={f.name} /><span><span style={{ fontWeight: 700 }}>{f.name}</span><span className="muted"> · {f.parent}</span>{f.former && <> <Status>Left</Status></>}</span></span>
                <span className="hide-sm muted" style={{ flex: "1 1 220px" }}>{show === "check" && why[f.id] ? cap(why[f.id].join(", ")) : f.studentIds.map((id) => `${s.students[id].first}${s.students[id].year ? ` (Year ${s.students[id].year})` : ""}`).join(", ") || "No students yet"}</span>
                <span className="hide-sm muted row" style={{ flex: "0 0 70px", justifyContent: "flex-end", gap: 5 }}>{f.tokens > 0 && f.tokens}</span>
                <span style={{ flex: "0 0 120px", textAlign: "right", fontWeight: 700 }} className={owing(s, f.id) ? "red" : "muted"}>{owing(s, f.id) ? money(owing(s, f.id)) : ""}</span>
              </Link>
            ))}
          </section>
        </>
      )}
      {creating && <FamilyModal onClose={() => setCreating(false)} onSaved={(id) => go(`/families/${id}`)} />}
    </div>
  );
}

function StudentCard({ st }) {
  const { s, act } = useStore();
  const [modal, setModal] = useState(null); // { move } | { add } | { edit } | { wait } | { leave }
  const [ask, asking] = useConfirm();
  const classes = classesOf(s, st.id);
  const waits = s.waitlist.filter((w) => w.studentId === st.id && (w.status === "active" || w.status === "offered"));
  const fam = s.families[st.familyId];
  const linked = !CAL.sample && fam && fam.hasAccount !== false;
  return (
    <section className="card">
      <div className="card-head">
        <div className="row" style={{ gap: 12 }}>
          <Avatar name={fullName(st)} size={34} />
          <div><span className="h2">{fullName(st)}</span><div className="muted">{st.year ? `Year ${st.year}` : "Year not set"} · {subjectText(st.subjects)}{st.school ? ` · ${st.school}` : ""}{st.att.length ? ` · came to ${st.att.filter(Boolean).length} of the last ${st.att.length} lessons` : ""}</div></div>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <LinkBtn onClick={() => setModal({ add: true })}>Add a class</LinkBtn>
          <Menu items={[{ label: "Edit name, year or subjects", icon: "edit", run: () => setModal({ edit: true }) }, s.can.waitAdd && { label: "Join a waitlist", icon: "clock", run: () => setModal({ wait: true }) },
            linked && { label: "Unlink from this family", icon: "swap", run: () => ask({ title: `Unlink ${fullName(st)} from the ${fam.name} family?`, text: `${st.first} keeps their classes but comes off ${fam.first || fam.parent}'s account. The family stops seeing ${st.first} in the app, and ${st.first} can't be invoiced until a parent is linked again. Use this when a student was put under the wrong parent.`, confirm: `Unlink ${st.first}`, onConfirm: () => act(A.unlinkStudent(st.id), `${st.first} unlinked from the ${fam.name} family`) }) },
            { label: `Delete ${st.first}`, icon: "trash", danger: true, run: () => ask({ title: `Delete ${fullName(st)}?`, text: `${st.first} comes out of ${classes.length ? `${classes.length === 1 ? "their class" : `all ${classes.length} classes`} and ` : ""}every future roll, and off the family's account. Past rolls and invoices are kept. This can't be undone. If they are only stopping a class, use Remove on that class instead.`, confirm: `Delete ${st.first}`, onConfirm: () => act(A.removeStudent(st.id), `${fullName(st)} deleted`) }) }].filter(Boolean)} />
        </div>
      </div>
      {classes.map((c) => {
        const w = wk(s, c.id), away = w.away.includes(st.id), when = CAL.nextWeek ? "next week" : "this week";
        return (
          <div key={c.id} className="li wrap">
            <div className="grow"><Link to={`/classes?c=${c.id}`}>{slot(c)}</Link><span className="muted"> · {tutorNames(s, c)}{away ? ` · away ${when}` : ""}</span></div>
            {w.missing || w.cancelled ? null : away ? <LinkBtn onClick={() => act(A.undoAway(c.id, st.id), `${st.first} is coming after all`)}>Undo away</LinkBtn> : <LinkBtn onClick={() => act(A.markAway(c.id, st.id), `${st.first} marked away. Token given`)}>Away {when}</LinkBtn>}
            <LinkBtn onClick={() => setModal({ move: c.id })}>Swap class</LinkBtn>
            <LinkBtn tone="danger" onClick={() => setModal({ leave: c.id })}>Remove</LinkBtn>
          </div>
        );
      })}
      {classes.length === 0 && <div className="li muted">Not enrolled in any class.</div>}
      {waits.map((w) => <div key={w.id} className="li muted">On the waitlist for <Link to={`/classes?c=${w.classId}`}>{slot(cls(s, w.classId))}</Link>{w.status === "offered" ? ` · seat offered until ${w.expires}` : ""}</div>)}
      {st.feedback && classes.length > 0 && (
        <div className="li wrap" style={{ alignItems: "flex-start" }}>
          <div className="grow">
            <span className="label">Tutor feedback · {st.feedbackBy || (tutorOf(s, st.id) ? tutorOf(s, st.id).name : "Tutor")}, {st.fbDays === 0 ? "today" : st.fbDays === 1 ? "yesterday" : `${st.fbDays} days ago`}</span>
            <div>{st.feedback}</div>
          </div>
          {st.fbDays >= 14 && s.can.nudgeFeedback && (st.fbNudged ? <span className="muted tiny">Tutor reminded</span> : <><Status tone="amber">None for two weeks</Status><LinkBtn onClick={() => act(A.nudgeFeedback([st.id]), "Reminder sent to the tutor")}>Remind the tutor</LinkBtn></>)}
        </div>
      )}
      {modal && modal.move && <PickClassModal askWeek title={`Swap ${st.first} to another class`} sub={`From ${slot(cls(s, modal.move))}`} exclude={classes.map((c) => c.id)} confirm="Swap" onClose={() => setModal(null)}
        onPick={(to, week) => act(A.move(st.id, modal.move, to, week), `${st.first} swapped to ${slot(cls(s, to))}`)} />}
      {modal && modal.add && <PickClassModal title={`Add a class for ${st.first}`} sub="They join from the next session and go onto every future roll" exclude={classes.map((c) => c.id)} confirm="Enrol" onClose={() => setModal(null)}
        onPick={(to) => act(A.enrol(st.id, to), `${st.first} enrolled in ${slot(cls(s, to))}`)} />}
      {modal && modal.wait && <PickClassModal allowFull title={`Waitlist for ${st.first}`} sub="Pick the class they want to swap into" exclude={classes.map((c) => c.id)} confirm="Add to the waitlist" onClose={() => setModal(null)}
        onPick={(to) => act(A.waitAdd(st.id, to, classes[0] ? classes[0].id : null, ""), `${st.first} is on the waitlist for ${slot(cls(s, to))}`)} />}
      {modal && modal.edit && <StudentModal familyId={st.familyId} studentId={st.id} onClose={() => setModal(null)} />}
      {modal && modal.leave && <LeaveModal st={st} classId={modal.leave} onClose={() => setModal(null)} />}
      {asking}
    </section>
  );
}

export function Family() {
  const { id } = useParams();
  const { s, act } = useStore();
  const [tab, setTab] = useState("students");
  const [modal, setModal] = useState(null);
  const [inv, setInv] = useState(null);
  const [note, setNote] = useState("");
  const [ask, asking] = useConfirm();
  const go = useNavigate();
  const f = s.families[id];
  if (!f) {
    // A student who has just been linked to a parent now lives under that family.
    const was = /^unlinked-(.+)$/.exec(id || ""), moved = was && s.students[was[1]];
    return <Navigate to={moved ? `/families/${moved.familyId}` : "/families"} replace />;
  }
  const orphan = !f.former && f.hasAccount === false ? s.students[f.studentIds[0]] : null;
  const invoices = s.invoices.filter((i) => i.familyId === id).sort(byNewest);
  const account = f.hasAccount !== false;
  const history = s.activity.filter((a) => a.familyId === id && !a.minor);
  const due = owing(s, id);
  const rewards = rewardsOwed(s, id);
  const drift = f.checked ? [] : checkIn(s, id);
  const saveNote = () => { if (note.trim()) { act(A.addNote(id, note.trim()), "Note saved"); setNote(""); } };

  return (
    <div className="page">
      <Link to="/families" className="row tiny" style={{ marginBottom: 8, gap: 2 }}><Icon name="left" size={14} />Families</Link>
      <div className="page-head" style={{ alignItems: "center" }}>
        <div className="row" style={{ gap: 16 }}>
          <Avatar name={f.name} size={56} />
          <div>
            <h1 className="h1">{f.name} family</h1>
            <div className="muted" style={{ marginTop: 4 }}>{[`${f.parent}${f.parent2 ? ` and ${f.parent2.name}` : ""}`, f.suburb, f.since && `with us since ${f.since}`].filter(Boolean).join(" · ")}{f.referredBy && s.families[f.referredBy] && <> · referred by the <Link to={`/families/${f.referredBy}`}>{s.families[f.referredBy].name} family</Link></>}</div>
          </div>
        </div>
        <div className="row wrap">
          {f.phone && <a className="btn" href={`tel:${f.phone.replace(/\s/g, "")}`}><Icon name="phone" size={15} />{f.phone}</a>}
          {f.email && <a className="btn" href={`mailto:${f.email}`}><Icon name="mail" size={15} />Email</a>}
          {account && <Btn tone="primary" icon="plus" disabled={!CAL.sample && !f.studentIds.length} onClick={() => setModal("invoice")}>New invoice</Btn>}
          {account && <Menu items={[{ label: "Edit parents and contact details", icon: "edit", run: () => setModal("edit") }, { label: "Add a student", icon: "userPlus", run: () => setModal("student") }, { label: "Adjust tokens", icon: "ticket", run: () => setModal("tokens") },
            { label: "Delete this family", icon: "trash", danger: true, run: () => (f.studentIds.length
              ? ask({ danger: false, only: true, title: "Delete the students first", text: `A family can only be deleted once it has no students. Delete ${f.studentIds.map((x) => s.students[x].first).join(", ").replace(/, ([^,]*)$/, " and $1")} from the menu beside their name, then come back here.`, confirm: "OK", onConfirm: () => {} })
              : ask({ title: `Delete the ${f.name} family?`, text: `${f.parent}'s login is deleted, so they can no longer sign in to the app, and their chats are closed. ${invoices.length ? `Their ${invoices.length === 1 ? "invoice is" : `${invoices.length} invoices are`} kept. ` : ""}This can't be undone.`, confirm: "Delete the family", onConfirm: () => Promise.resolve(act(A.deleteFamily(id), `${f.name} family deleted`)).then((out) => { if (out) go("/families"); }) })) }]} />}
        </div>
      </div>
      {!account && (f.former || !orphan
        ? <div className="note warn" style={{ marginBottom: 20 }}>{f.former ? "This family's login has been deleted. Their invoices are kept here for the record." : "No parent login is linked to this family."}</div>
        : <div className="note warn row between wrap" style={{ marginBottom: 20 }}><span>No parent login is linked to {orphan.first}, so they can't be invoiced or messaged.</span><Btn size="sm" onClick={() => setModal("link")}>Link a parent</Btn></div>)}
      <section className="card" style={{ marginBottom: 28 }}>
        <div className="facts">
          <div className="fact"><div className="label">Owing</div><div className={`num ${due ? "red" : ""}`}>{money(due)}</div></div>
          <div className="fact"><div className="label">Tokens</div><div className="row" style={{ alignItems: "baseline" }}><span className="num">{f.tokens}</span>{account && <LinkBtn onClick={() => setModal("tokens")}>Adjust</LinkBtn>}</div></div>
          <div className="fact"><div className="label">Classes a week</div><div className="num">{enrolmentsOf(s, id).length}</div></div>
          <div className="fact"><div className="label">A full term</div><div className="num">{money(termAmount(s, id, CAL.nextWeeks))}</div></div>
          {s.can.appActivity && <div className="fact"><div className="label">Last in the app</div><div className={`num ${f.opened === null || f.opened >= 14 ? "amber" : ""}`}>{openedText(f)}</div>{f.unread > 0 && <div className="muted tiny">{f.unread} announcements unread</div>}</div>}
        </div>
      </section>
      {account && drift.length >= 2 && (
        <div className="note warn row between wrap" style={{ marginBottom: 20 }}>
          <span>Worth a call: {drift.join(", ")}.</span>
          <Btn size="sm" onClick={() => act(A.checkedIn(id, "Checked in by phone."), "Marked as checked in")}>I've checked in</Btn>
        </div>
      )}
      {rewards.length > 0 && <div className="note" style={{ marginBottom: 20 }}>Owed a $100 referral reward for the {rewards.map((r) => r.family).join(" and ")} family. Take it off their next term invoice, then tick it off under <Link to="/new?tab=referrals">Referrals</Link>.</div>}

      <Tabs value={tab} onChange={setTab} options={[["students", "Students and classes"], ["invoices", `Invoices (${invoices.length})`], ["notes", "Notes and history"]]} />

      {tab === "students" && (
        <div className="stack" style={{ gap: 16 }}>
          {f.studentIds.map((sid) => <StudentCard key={sid} st={s.students[sid]} />)}
          {f.studentIds.length === 0 && <div className="card"><Empty title="No students yet">Add the first student to enrol them in a class.</Empty></div>}
          {account && <div><Btn icon="plus" onClick={() => setModal("student")}>Add a student</Btn></div>}
        </div>
      )}

      {tab === "invoices" && (
        <section className="card">
          {invoices.length === 0 && <Empty title="No invoices yet">{s.can.termRun ? "Term invoices are sent once a term from Money." : "Send one with New invoice."}</Empty>}
          {invoices.map((i) => (
            <button key={i.id} type="button" className="li click wrap" onClick={() => setInv(i.id)}>
              <div className="grow"><span style={{ fontWeight: 600 }}>Invoice {i.no} · {i.term}</span><br /><span className="muted tiny">{i.lines.map((l) => l.desc).join(" · ")}</span></div>
              <span style={{ flex: "0 0 80px", textAlign: "right", fontWeight: 600 }}>{money(i.amount)}</span>
              <span style={{ flex: "0 0 150px", textAlign: "right" }}>{i.status === "paid" ? <span className="muted">Paid {i.paidOn}</span> : i.status === "draft" ? <Status>Draft</Status> : <Status tone={i.status === "overdue" ? "red" : "amber"}>{i.status === "overdue" ? `Overdue ${i.days} days` : `Due ${i.due}`}</Status>}</span>
            </button>
          ))}
        </section>
      )}

      {tab === "notes" && (
        <div className="grid-2">
          <section className="stack-sm">
            <h2 className="h2">Notes</h2>
            {account && <div className="row">
              <input className="input" value={note} onChange={(e) => setNote(e.target.value)} onKeyDown={(e) => e.key === "Enter" && saveNote()} placeholder="Add a note about this family" aria-label="Add a note" />
              <Btn onClick={saveNote} disabled={!note.trim()}>Save</Btn>
            </div>}
            {f.notes.length === 0 && <p className="muted">No notes yet.</p>}
            {f.notes.map((n, i) => <div key={i} className="note">{n.text}<div className="tiny muted">{n.by}, {n.when}</div></div>)}
          </section>
          <section className="stack-sm">
            <h2 className="h2">History</h2>
            <div className="card">
              {history.length === 0 && <div className="li muted">Nothing recorded yet.</div>}
              {history.map((a) => <div key={a.id} className="li" style={{ alignItems: "flex-start" }}><span className="muted" style={{ flex: "0 0 72px" }}>{a.when}</span><span className="grow">{a.text}</span></div>)}
            </div>
          </section>
        </div>
      )}
      {modal === "invoice" && <InvoiceModal familyId={id} onClose={() => setModal(null)} />}
      {modal === "edit" && <FamilyModal familyId={id} onClose={() => setModal(null)} />}
      {modal === "student" && <StudentModal familyId={id} onClose={() => setModal(null)} />}
      {modal === "tokens" && <TokensModal familyId={id} onClose={() => setModal(null)} />}
      {modal === "link" && orphan && <LinkParentModal studentId={orphan.id} onClose={() => setModal(null)} />}
      {asking}
      {inv && <InvoiceDrawer invoiceId={inv} onClose={() => setInv(null)} />}
    </div>
  );
}
