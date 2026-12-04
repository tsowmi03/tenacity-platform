import { useState } from "react";
import { A, useStore } from "../store.jsx";
import { Confirm } from "../dialogs.jsx";
import { Avatar, Btn, Drawer, Empty, Icon, IconBtn, LinkBtn, Menu, Seg, Status, Tabs } from "../ui.jsx";

// Everyone an announcement went to, with whether they opened it.
function audienceOf(s, a) {
  if (a.people) return a.people;
  const parents = Object.values(s.families).sort((x, y) => x.name.localeCompare(y.name)).map((f) => ({ id: f.id, name: f.parent, role: "Parent" }));
  const tutors = Object.values(s.staff).map((t) => ({ id: t.id, name: t.name, role: "Tutor" }));
  const all = a.audience === "Tutors" ? tutors : a.audience === "Parents" ? parents : [...tutors, ...parents];
  return all.map((p, i) => ({ ...p, opened: i < a.opened }));
}

function Readers({ id, onClose }) {
  const { s, act } = useStore();
  const [show, setShow] = useState("all");
  const [q, setQ] = useState("");
  const a = s.announcements.find((x) => x.id === id);
  if (!a) return null;
  const people = audienceOf(s, a);
  const list = people.filter((p) => (show === "all" || (show === "opened") === p.opened) && p.name.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <Drawer label={a.title} onClose={onClose}>
      <div className="modal-head">
        <div><div className="h2">{a.title}</div><div className="muted">{a.when} · {a.audience} · {a.via}</div></div>
        <div className="row" style={{ gap: 2 }}>
          <Menu items={[{ label: a.archived ? "Publish again" : "Archive", icon: "archive", run: () => act(A.announcement(a.id, { archived: !a.archived }), a.archived ? "Published again" : "Archived. Families no longer see it") }]} />
          <IconBtn icon="x" label="Close" onClick={onClose} />
        </div>
      </div>
      <div className="modal-body" style={{ paddingBottom: 24 }}>
        <p>{a.body}</p>
        <div className="row wrap">
          <Seg value={show} onChange={setShow} options={[{ value: "all", label: "All", count: people.length }, { value: "opened", label: "Opened", count: people.filter((p) => p.opened).length }, { value: "not", label: "Not opened", count: people.filter((p) => !p.opened).length }]} />
        </div>
        <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name" aria-label="Search" />
        <div>
          {list.map((p) => (
            <div key={p.role + p.id} className="li" style={{ padding: "8px 0", minHeight: 0 }}>
              <Avatar name={p.name} size={28} one={p.role !== "Parent"} />
              <span className="grow">{p.name}<span className="muted tiny"> · {p.role}</span></span>
              {p.opened ? <span className="muted tiny">Opened</span> : <Status>Not opened</Status>}
            </div>
          ))}
          {list.length === 0 && <p className="muted">Nobody matches.</p>}
        </div>
        <p className="muted tiny">Counts people with an app account now. Someone who joined after it was sent shows as not opened.</p>
      </div>
    </Drawer>
  );
}

function InApp() {
  const { s, act } = useStore();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [audience, setAudience] = useState("Everyone");
  const [via, setVia] = useState("App");
  const [open, setOpen] = useState(null);
  const [show, setShow] = useState("published");
  const [asking, setAsking] = useState(false);
  const families = Object.keys(s.families).length, staff = Object.keys(s.staff).length;
  const reach = s.reach ? s.reach[audience] : audience === "Tutors" ? staff : audience === "Parents" ? families : families + staff;
  const ok = title.trim() && body.trim();
  const send = () => {
    act(A.announce({ title: title.trim(), body: body.trim(), audience, via }), `Sent to ${reach} people`);
    setTitle(""); setBody("");
  };
  const list = s.announcements.filter((a) => a.archived === (show === "archived"));
  return (
    <div className="cols">
      <div className="stack">
        <section className="card">
          <div className="pad stack-sm" style={{ gap: 16 }}>
            <label className="field">Title<input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Classes are on this public holiday" maxLength={60} /></label>
            <label className="field">Message<textarea className="input" value={body} onChange={(e) => setBody(e.target.value)} placeholder="Say what's happening, when, and what families need to do." /></label>
            <div className="row wrap" style={{ gap: 20 }}>
              <div className="field">Who gets it<Seg value={audience} onChange={setAudience} options={["Everyone", "Parents", "Tutors"].map((v) => ({ value: v, label: v }))} /></div>
              {s.can.announceEmail && <div className="field">How<Seg value={via} onChange={setVia} options={["App", "App and email"].map((v) => ({ value: v, label: v }))} /></div>}
            </div>
          </div>
          <div className="card-foot">
            <span className="muted tiny">Goes out straight away{via === "App" ? "" : ", with an email as well"}.</span>
            <Btn tone="primary" icon="send" disabled={!ok} onClick={() => setAsking(true)}>Send to {reach} people</Btn>
          </div>
        </section>
        <section>
          <div className="section-head"><h2 className="h2">Sent</h2><Seg value={show} onChange={setShow} options={[{ value: "published", label: "Published" }, { value: "archived", label: "Archived" }]} /></div>
          <div className="card">
            {list.length === 0 && <Empty title="Nothing here">Archived announcements are hidden from families.</Empty>}
            {list.map((a) => {
              const of = audienceOf(s, a).length;
              return (
                <button key={a.id} type="button" className="li click wrap" style={{ alignItems: "flex-start" }} onClick={() => setOpen(a.id)}>
                  <div className="grow"><span style={{ fontWeight: 700 }}>{a.title}</span><br /><span className="muted">{a.body}</span></div>
                  <div className="stack-sm" style={{ flex: "0 0 190px", gap: 6 }}>
                    <div className="muted tiny">{a.when} · {a.audience} · {a.via}</div>
                    <div className="meter" role="img" aria-label={`${a.opened} of ${of} opened`}><i style={{ width: `${(a.opened / of) * 100}%`, background: "var(--green-fill)" }} /></div>
                    <div className="muted tiny">{a.opened} of {of} opened · see who</div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </div>
      <section style={{ position: "sticky", top: 24 }}>
        <div className="section-head"><h2 className="h2">On their phone</h2></div>
        <div className="card pad stack-sm">
          <div className="phone-note">
            <img src="/favicon.png" alt="" />
            <div className="grow">
              <div className="row between tiny muted" style={{ fontWeight: 600 }}><span>Tenacity Tutoring</span><span>now</span></div>
              <div style={{ fontWeight: 700 }}>{title.trim() || "Your title"}</div>
              <div className={body.trim() ? "" : "muted"} style={{ overflowWrap: "anywhere" }}>{body.trim() || "Your message shows here as you type."}</div>
            </div>
          </div>
          <div className="muted tiny">{reach} people get this as a notification in the app{via === "App" ? "." : " and as an email."}</div>
        </div>
      </section>
      {open && <Readers id={open} onClose={() => setOpen(null)} />}
      {asking && <Confirm title={`Send "${title.trim()}" to ${reach} ${reach === 1 ? "person" : "people"}?`} text={`${audience === "Everyone" ? "Every parent and tutor gets" : audience === "Parents" ? "Every parent gets" : "Every tutor gets"} a notification on their phone now. It can be archived afterwards, but not unsent.`} confirm="Send it" onConfirm={send} onClose={() => setAsking(false)} />}
    </div>
  );
}

const BLOCKS = { text: "Text", heading: "Heading", announcement: "An announcement", button: "Button", links: "List of links", signature: "Sign-off", divider: "Line", spacer: "Gap" };
const blank = (type) => ({ id: `b${Date.now()}`, type, text: type === "signature" ? "Tom and Josh" : "", style: "plain", link: "", ref: "" });

function BlockView({ b, s }) {
  if (b.type === "heading") return <h3 style={{ margin: "6px 0 0", fontSize: 18 }}>{b.text || "Heading"}</h3>;
  if (b.type === "announcement") { const a = s.announcements.find((x) => x.id === b.ref); return <div className="mail-card"><b>{a ? a.title : "Choose an announcement"}</b>{a && <div>{a.body}</div>}</div>; }
  if (b.type === "button") return <div><span className="mail-btn">{b.text || "Button"}</span>{!b.link && <div className="tiny red">Add a link, or this button goes nowhere.</div>}</div>;
  if (b.type === "links") return <ul style={{ margin: 0, paddingLeft: 18 }}>{(b.text || "First link").split("\n").filter(Boolean).map((l, i) => <li key={i} style={{ color: "var(--link)" }}>{l.split("|")[0].trim()}</li>)}</ul>;
  if (b.type === "signature") return <div className="muted">Thanks,<br /><b style={{ color: "var(--text)" }}>{b.text}</b></div>;
  if (b.type === "divider") return <hr style={{ border: 0, borderTop: "1px solid var(--line)", width: "100%" }} />;
  if (b.type === "spacer") return <div style={{ height: 16 }} />;
  return <div className={b.style && b.style !== "plain" ? "mail-card" : ""} style={{ whiteSpace: "pre-wrap" }}>{b.text || "Your text"}</div>;
}

function Composer({ id, onClose }) {
  const { s, act, toast } = useStore();
  const saved = s.emails.find((e) => e.id === id);
  const [e, setE] = useState(saved || { id, status: "draft", subject: "", preview: "", headline: "", closing: "", blocks: [blank("text")] });
  const [modal, setModal] = useState(null);
  const [test, setTest] = useState("tom@example.com");
  const sent = e.status === "sent";
  const set = (patch) => setE({ ...e, ...patch });
  const setBlock = (i, patch) => set({ blocks: e.blocks.map((b, n) => (n === i ? { ...b, ...patch } : b)) });
  const move = (i, d) => { const b = [...e.blocks]; [b[i], b[i + d]] = [b[i + d], b[i]]; set({ blocks: b }); };
  const problems = [!e.subject.trim() && "a subject line", e.blocks.length === 0 && "at least one block", e.blocks.some((b) => b.type === "button" && !b.link.trim()) && "a link on every button", e.blocks.some((b) => b.type === "announcement" && !b.ref) && "an announcement chosen"].filter(Boolean);
  const save = () => { act(A.saveEmail(e), "Draft saved"); };
  return (
    <>
      <div className="row between wrap" style={{ marginBottom: 16 }}>
        <LinkBtn onClick={onClose}><span className="row" style={{ gap: 2 }}><Icon name="left" size={14} />All emails</span></LinkBtn>
        {!sent && <div className="row wrap">
          <Btn onClick={save}>Save draft</Btn>
          <Btn tone="primary" icon="send" disabled={problems.length > 0} onClick={() => setModal("send")}>Send to {Object.keys(s.families).length} parents</Btn>
          <Menu items={[{ label: "Delete this draft", icon: "trash", danger: true, run: () => { act(A.deleteEmail(e.id), "Draft deleted"); onClose(); } }]} />
        </div>}
      </div>
      <div className="grid-2" style={{ alignItems: "flex-start" }}>
        <div className="stack">
          <section className="card pad stack-sm" style={{ gap: 14 }}>
            <label className="field">Subject line<input className="input" disabled={sent} value={e.subject} onChange={(x) => set({ subject: x.target.value })} placeholder="Exam timetables are out, plus a parking change" /></label>
            <label className="field">Inbox preview line<input className="input" disabled={sent} value={e.preview} onChange={(x) => set({ preview: x.target.value })} placeholder="The grey line beside the subject" /></label>
            <label className="field">Headline in the banner<input className="input" disabled={sent} value={e.headline} onChange={(x) => set({ headline: x.target.value })} placeholder="Leave empty to use the subject line" /></label>
          </section>
          <section>
            <div className="section-head"><h2 className="h2">What's in it</h2></div>
            <div className="card">
              {e.blocks.length === 0 && <div className="li muted">Nothing in this email yet. Add a block below.</div>}
              {e.blocks.map((b, i) => (
                <div key={b.id} className="li wrap" style={{ alignItems: "flex-start" }}>
                  <span className="label" style={{ flex: "0 0 104px", paddingTop: 9 }}>{BLOCKS[b.type]}</span>
                  <div className="grow stack-sm" style={{ gap: 8 }}>
                    {b.type === "text" && <><textarea className="input" disabled={sent} style={{ minHeight: 70 }} value={b.text} onChange={(x) => setBlock(i, { text: x.target.value })} aria-label="Text" /><select className="input" disabled={sent} style={{ width: 150, height: 34 }} value={b.style || "plain"} onChange={(x) => setBlock(i, { style: x.target.value })} aria-label="Style"><option value="plain">Plain</option><option value="note">Note</option><option value="card">Card</option><option value="info">Info box</option></select></>}
                    {(b.type === "heading" || b.type === "signature") && <input className="input" disabled={sent} value={b.text} onChange={(x) => setBlock(i, { text: x.target.value })} aria-label={BLOCKS[b.type]} />}
                    {b.type === "announcement" && <select className="input" disabled={sent} value={b.ref} onChange={(x) => setBlock(i, { ref: x.target.value })} aria-label="Announcement"><option value="">Choose an announcement</option>{s.announcements.map((a) => <option key={a.id} value={a.id}>{a.title} ({a.when})</option>)}</select>}
                    {b.type === "button" && <div className="row"><input className="input" disabled={sent} value={b.text} onChange={(x) => setBlock(i, { text: x.target.value })} placeholder="Button text" aria-label="Button text" /><input className="input" disabled={sent} value={b.link} onChange={(x) => setBlock(i, { link: x.target.value })} placeholder="https://" aria-label="Button link" /></div>}
                    {b.type === "links" && <textarea className="input" disabled={sent} style={{ minHeight: 70 }} value={b.text} onChange={(x) => setBlock(i, { text: x.target.value })} placeholder={"One a line: Label | https://link"} aria-label="Links" />}
                    {(b.type === "divider" || b.type === "spacer") && <span className="muted tiny" style={{ paddingTop: 9 }}>Nothing to fill in.</span>}
                  </div>
                  {!sent && <span className="row" style={{ gap: 0 }}>
                    <IconBtn icon="up" label="Move up" disabled={i === 0} onClick={() => move(i, -1)} />
                    <IconBtn icon="down" label="Move down" disabled={i === e.blocks.length - 1} onClick={() => move(i, 1)} />
                    <IconBtn icon="x" label="Remove" onClick={() => set({ blocks: e.blocks.filter((_, n) => n !== i) })} />
                  </span>}
                </div>
              ))}
              {!sent && <div className="card-foot" style={{ justifyContent: "flex-start", flexWrap: "wrap" }}><span className="muted tiny">Add</span>{Object.entries(BLOCKS).map(([k, label]) => <Btn key={k} size="sm" onClick={() => set({ blocks: [...e.blocks, blank(k)] })}>{label}</Btn>)}</div>}
            </div>
          </section>
          <section className="card pad stack-sm">
            <label className="field">Closing panel at the bottom<input className="input" disabled={sent} value={e.closing || ""} onChange={(x) => set({ closing: x.target.value })} placeholder="Open the Tenacity app for timetables, invoices and messages." /><span className="muted tiny" style={{ fontWeight: 400 }}>Leave empty to leave the panel out.</span></label>
          </section>
          {!sent && <section className="card pad stack-sm">
            <div className="field">Send yourself a test<div className="row"><input className="input" value={test} onChange={(x) => setTest(x.target.value)} aria-label="Test address" /><Btn disabled={!test.includes("@") || !e.subject.trim()} onClick={() => toast(`Test sent to ${test}`)}>Send test</Btn></div><span className="muted tiny" style={{ fontWeight: 400 }}>Goes to this one address. Parents are not emailed.</span></div>
          </section>}
        </div>
        <section style={{ position: "sticky", top: 24 }}>
          <div className="section-head"><h2 className="h2">Preview</h2>{sent ? <Status tone="green">Sent {e.when}</Status> : problems.length > 0 && <span className="muted tiny">Needs {problems[0]}</span>}</div>
          <div className="mail">
            <div className="mail-inbox"><b>Tenacity Tutoring</b><span>{e.subject || "Subject line"}</span><span className="muted">{e.preview || "Inbox preview line"}</span></div>
            <div className="mail-banner"><small>Tenacity Tutoring</small>{e.headline || e.subject || "Your headline"}</div>
            <div className="mail-body">{e.blocks.map((b) => <BlockView key={b.id} b={b} s={s} />)}</div>
            {e.closing && <div className="mail-close">{e.closing}</div>}
          </div>
        </section>
      </div>
      {modal === "send" && <Confirm title={`Send to ${Object.keys(s.families).length} parents?`} text={`"${e.subject}" goes to every parent's email now. It can't be unsent.`} confirm="Send the email" onConfirm={() => { act((st) => A.sendEmail(e.id)(A.saveEmail(e)(st)), "Email sent to every parent"); onClose(); }} onClose={() => setModal(null)} />}
    </>
  );
}

function ByEmail() {
  const { s, act } = useStore();
  const [open, setOpen] = useState(null);
  // Until the composer moves here, emails are written in the classic portal's composer.
  if (!s.can.emailComposer) return (
    <div className="stack-sm">
      <div className="row between wrap">
        <span className="muted">An email to every parent: a round-up of recent announcements, plus anything else worth saying.</span>
        <a className="btn primary" href="/classic/weekly-update/new"><Icon name="plus" size={15} />New email</a>
      </div>
      <section className="card">
        <div className="li th"><span className="grow">Subject</span><span style={{ flex: "0 0 90px" }}>Status</span><span className="hide-sm" style={{ flex: "0 0 150px" }}>Delivered</span><span className="hide-sm" style={{ flex: "0 0 120px" }}>Last edited</span></div>
        {s.emails.length === 0 && <Empty title="No emails yet">Start one with New email.</Empty>}
        {s.emails.map((e) => (
          <a key={e.id} className="li click wrap" href={`/classic/weekly-update/${e.id}`}>
            <span className="grow" style={{ fontWeight: 700 }}>{e.subject || "No subject yet"}</span>
            <span style={{ flex: "0 0 90px" }}><Status tone={e.status === "sent" ? "green" : ""}>{e.status === "sent" ? "Sent" : e.status === "sending" ? "Sending" : "Draft"}</Status></span>
            <span className="hide-sm muted" style={{ flex: "0 0 150px" }}>{e.status === "sent" ? `${e.delivered} of ${e.recipients} parents` : ""}</span>
            <span className="hide-sm muted" style={{ flex: "0 0 120px" }}>{e.status === "sent" ? e.when : e.edited}</span>
          </a>
        ))}
      </section>
      <p className="muted tiny">Picking an email opens the composer in the classic portal, where it is written, tested and sent.</p>
    </div>
  );
  if (open) return <Composer key={open} id={open} onClose={() => setOpen(null)} />;
  const copy = (e) => { const id = `e${Date.now()}`; act(A.saveEmail({ ...e, id, status: "draft", when: undefined, recipients: undefined, delivered: undefined, subject: e.subject }), "Copied into a new draft"); setOpen(id); };
  return (
    <div className="stack-sm">
      <div className="row between wrap">
        <span className="muted">An email to every parent: a round-up of recent announcements, plus anything else worth saying.</span>
        <Btn tone="primary" icon="plus" onClick={() => setOpen(`e${Date.now()}`)}>New email</Btn>
      </div>
      <section className="card">
        <div className="li th"><span className="grow">Subject</span><span style={{ flex: "0 0 90px" }}>Status</span><span className="hide-sm" style={{ flex: "0 0 150px" }}>Delivered</span><span className="hide-sm" style={{ flex: "0 0 120px" }}>Last edited</span><span style={{ flex: "0 0 110px" }} /></div>
        {s.emails.length === 0 && <Empty title="No emails yet">Start one with New email.</Empty>}
        {s.emails.map((e) => (
          <div key={e.id} className="li click wrap" role="button" tabIndex={0} onClick={() => setOpen(e.id)} onKeyDown={(x) => { if (x.key === "Enter" || x.key === " ") { x.preventDefault(); setOpen(e.id); } }}>
            <span className="grow" style={{ fontWeight: 700 }}>{e.subject || "No subject yet"}</span>
            <span style={{ flex: "0 0 90px" }}><Status tone={e.status === "sent" ? "green" : ""}>{e.status === "sent" ? "Sent" : "Draft"}</Status></span>
            <span className="hide-sm muted" style={{ flex: "0 0 150px" }}>{e.status === "sent" ? `${e.delivered} of ${e.recipients} parents` : ""}</span>
            <span className="hide-sm muted" style={{ flex: "0 0 120px" }}>{e.status === "sent" ? e.when : e.edited}</span>
            <span style={{ flex: "0 0 110px", textAlign: "right" }}>{e.status === "sent" && <LinkBtn onClick={(x) => { x.stopPropagation(); copy(e); }}>Start from this</LinkBtn>}</span>
          </div>
        ))}
      </section>
    </div>
  );
}

export default function Announcements() {
  const [tab, setTab] = useState("app");
  return (
    <div className="page">
      <div className="page-head"><h1 className="h1">Announcements</h1></div>
      <Tabs value={tab} onChange={setTab} options={[["app", "In the app"], ["email", "Email to parents"]]} />
      {tab === "app" ? <InApp /> : <ByEmail />}
    </div>
  );
}
