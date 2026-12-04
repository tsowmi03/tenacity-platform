import { useState } from "react";
import { A, useStore } from "../store.jsx";
import { Confirm } from "../dialogs.jsx";
import { Avatar, Btn, Drawer, Empty, IconBtn, LinkBtn, Menu, Seg, Status, Tabs } from "../ui.jsx";
import EmailComposer from "./EmailComposer.jsx";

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
  const [how, setVia] = useState("App");
  // An email goes to parents only, so there is none to offer for a message to tutors.
  const via = audience === "Tutors" ? "App" : how;
  const emailed = s.mail ? s.mail.eligible : Object.keys(s.families).length;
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
              {s.can.announceEmail && audience !== "Tutors" && <div className="field">How<Seg value={via} onChange={setVia} options={["App", "App and email"].map((v) => ({ value: v, label: v }))} /></div>}
            </div>
          </div>
          <div className="card-foot">
            <span className="muted tiny">Goes out straight away{via === "App" ? "" : `, and ${emailed} ${emailed === 1 ? "parent gets" : "parents get"} it as an email too`}.</span>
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
          <div className="muted tiny">{reach} people get this as a notification in the app{via === "App" ? "." : `, and ${emailed} ${emailed === 1 ? "parent gets" : "parents get"} it as an email.`}</div>
        </div>
      </section>
      {open && <Readers id={open} onClose={() => setOpen(null)} />}
      {asking && <Confirm title={`Send "${title.trim()}" to ${reach} ${reach === 1 ? "person" : "people"}?`} text={`${audience === "Everyone" ? "Every parent and tutor gets" : audience === "Parents" ? "Every parent gets" : "Every tutor gets"} a notification on their phone now${via === "App" ? "" : `, and ${emailed} ${emailed === 1 ? "parent is" : "parents are"} emailed`}. It can be archived afterwards, but not unsent.`} confirm="Send it" onConfirm={send} onClose={() => setAsking(false)} />}
    </div>
  );
}

function ByEmail() {
  const { s, act, sample } = useStore();
  const [open, setOpen] = useState(null);
  // A new email, empty or copied from one already sent, opens as soon as its draft exists.
  const start = (from) => {
    const id = `e${Date.now()}`;
    Promise.resolve(act(A.newEmail(id, from && from.id), from ? "Copied into a new draft, without its announcements" : undefined)).then((out) => { const made = sample ? id : out && out.id; if (made) setOpen(made); });
  };
  if (open && s.emails.some((e) => e.id === open)) return <EmailComposer key={open} id={open} onClose={() => setOpen(null)} onCopy={start} />;
  const label = { sent: "Sent", sending: "Sending", failed: "Not sent" };
  return (
    <div className="stack-sm">
      <div className="row between wrap">
        <span className="muted">An email to every parent: a round-up of recent announcements, plus anything else worth saying.</span>
        <Btn tone="primary" icon="plus" onClick={() => start()}>New email</Btn>
      </div>
      <section className="card">
        <div className="li th"><span className="grow">Subject</span><span style={{ flex: "0 0 90px" }}>Status</span><span className="hide-sm" style={{ flex: "0 0 150px" }}>Delivered</span><span className="hide-sm" style={{ flex: "0 0 120px" }}>Last edited</span><span style={{ flex: "0 0 110px" }} /></div>
        {s.emails.length === 0 && <Empty title="No emails yet">Start one with New email.</Empty>}
        {s.emails.map((e) => (
          <div key={e.id} className="li click wrap" role="button" tabIndex={0} onClick={() => setOpen(e.id)} onKeyDown={(x) => { if (x.key === "Enter" || x.key === " ") { x.preventDefault(); setOpen(e.id); } }}>
            <span className="grow" style={{ fontWeight: 700 }}>{e.subject || "No subject yet"}</span>
            <span style={{ flex: "0 0 90px" }}><Status tone={e.status === "sent" ? "green" : ""}>{label[e.status] || "Draft"}</Status></span>
            <span className="hide-sm muted" style={{ flex: "0 0 150px" }}>{e.status === "sent" ? `${e.delivered ?? 0} of ${e.recipients ?? 0} parents` : ""}</span>
            <span className="hide-sm muted" style={{ flex: "0 0 120px" }}>{e.status === "sent" ? e.when : e.edited}</span>
            <span style={{ flex: "0 0 110px", textAlign: "right" }}>{e.status === "sent" && <LinkBtn onClick={(x) => { x.stopPropagation(); start(e); }}>Start from this</LinkBtn>}</span>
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
