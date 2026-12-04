// Writing an email to every parent: the subject and banner, a stack of blocks,
// and the closing panel. The draft is the same one the email renderer reads, so
// what is typed here is what is sent.
import { useEffect, useRef, useState } from "react";
import { A, useStore } from "../store.jsx";
import { Confirm } from "../dialogs.jsx";
import { Btn, Icon, IconBtn, LinkBtn, Menu, Status } from "../ui.jsx";
import {
  ALIGNMENTS, BLOCK_TYPES, DEFAULT_CTA, DEFAULT_MASTHEAD_EYEBROW, DEFAULT_NOTE_EYEBROW, RICH_TEXT_HINT, SPACER_SIZES, TEXT_STYLES,
  blockProblems, blockRendersInEmail, blockTypeLabel, moveBlock, newBlock, textStyle,
} from "../../backend/weeklyUpdateBlocks";
import { draftBlockers } from "../../pages/weeklyUpdateDigest";

export const blankEmail = (id) => ({ id, status: "draft", subject: "", preheader: "", masthead: { eyebrow: DEFAULT_MASTHEAD_EYEBROW, title: "" }, cta: { ...DEFAULT_CTA }, blocks: [newBlock("text")] });
const people = (n) => `${n} ${n === 1 ? "parent" : "parents"}`;
// Announcements a parent can see, which are the only ones worth emailing them.
const forParents = (s, keep) => s.announcements.filter((a) => a.id === keep || (!a.archived && a.audience !== "Tutors" && a.audience !== "Admins"));

function Field({ label, hint, children }) {
  return <label className="field">{label}{children}{hint && <span className="muted tiny" style={{ fontWeight: 400 }}>{hint}</span>}</label>;
}

function BlockFields({ b, set, s }) {
  const text = (key, props = {}) => <input className="input" value={b[key] || ""} onChange={(x) => set({ [key]: x.target.value })} {...props} />;
  if (b.type === "text") return (
    <>
      <div className="row wrap"><select className="input" style={{ width: 150, height: 34 }} value={b.tone || "plain"} onChange={(x) => set({ tone: x.target.value })} aria-label="How it looks">{TEXT_STYLES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</select><span className="muted tiny">{textStyle(b.tone).description}</span></div>
      {textStyle(b.tone).eyebrow && text("eyebrow", { placeholder: DEFAULT_NOTE_EYEBROW, "aria-label": "Small label above the note" })}
      {text("title", { placeholder: "Title, if it needs one", "aria-label": "Title" })}
      <textarea className="input" style={{ minHeight: 90 }} value={b.body || ""} onChange={(x) => set({ body: x.target.value })} aria-label="Text" placeholder="What you want to say" />
      <span className="muted tiny">{RICH_TEXT_HINT}</span>
    </>
  );
  if (b.type === "heading") return <>{text("eyebrow", { placeholder: "Small label above, if you want one", "aria-label": "Small label" })}{text("title", { placeholder: "Heading", "aria-label": "Heading" })}</>;
  if (b.type === "announcement") return (
    <>
      <select className="input" value={b.announcementId || ""} onChange={(x) => set({ announcementId: x.target.value })} aria-label="Announcement">
        <option value="">Choose an announcement</option>
        {forParents(s, b.announcementId).map((a) => <option key={a.id} value={a.id}>{a.title} ({a.when})</option>)}
      </select>
      {text("eyebrow", { placeholder: "Small label above, if you want one", "aria-label": "Small label" })}
      <span className="muted tiny">Shows the announcement's title and message as they are when the email is sent.</span>
    </>
  );
  if (b.type === "button") return (
    <div className="row wrap">
      {text("label", { placeholder: "Button text", "aria-label": "Button text", style: { flex: "1 1 140px" } })}
      {text("url", { placeholder: "https://", "aria-label": "Button link", style: { flex: "2 1 200px" } })}
      <select className="input" style={{ flex: "0 0 110px" }} value={b.align || "left"} onChange={(x) => set({ align: x.target.value })} aria-label="Position">{ALIGNMENTS.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}</select>
    </div>
  );
  if (b.type === "linkList") {
    const links = b.links && b.links.length ? b.links : [{ label: "", url: "" }];
    const setLink = (i, patch) => set({ links: links.map((l, n) => (n === i ? { ...l, ...patch } : l)) });
    return (
      <>
        {text("title", { placeholder: "Title above the links, if you want one", "aria-label": "Title" })}
        {links.map((l, i) => (
          <div key={i} className="row">
            <input className="input" value={l.label} onChange={(x) => setLink(i, { label: x.target.value })} placeholder="Label" aria-label={`Link ${i + 1} label`} style={{ flex: "1 1 120px" }} />
            <input className="input" value={l.url} onChange={(x) => setLink(i, { url: x.target.value })} placeholder="https://" aria-label={`Link ${i + 1} address`} style={{ flex: "2 1 180px" }} />
            <IconBtn icon="x" label={`Remove link ${i + 1}`} disabled={links.length === 1} onClick={() => set({ links: links.filter((_, n) => n !== i) })} />
          </div>
        ))}
        <div><LinkBtn onClick={() => set({ links: [...links, { label: "", url: "" }] })}>Add another link</LinkBtn></div>
      </>
    );
  }
  if (b.type === "signature") return (
    <>
      <div className="row wrap">{text("name", { placeholder: "Name", "aria-label": "Name", style: { flex: "1 1 140px" } })}{text("role", { placeholder: "Role, if you want one", "aria-label": "Role", style: { flex: "1 1 140px" } })}</div>
      {text("body", { placeholder: "A line above the name, such as Thanks", "aria-label": "Line above the name" })}
    </>
  );
  if (b.type === "spacer") return <select className="input" style={{ width: 150 }} value={b.size || "md"} onChange={(x) => set({ size: x.target.value })} aria-label="Size of the gap">{SPACER_SIZES.map((z) => <option key={z.id} value={z.id}>{z.label}</option>)}</select>;
  return <span className="muted tiny" style={{ paddingTop: 9 }}>A line across the email. Nothing to fill in.</span>;
}

// A rough drawing of one block, for when the real email can't be rendered.
function BlockView({ b, s }) {
  if (b.type === "heading") return <div>{b.eyebrow && <div className="label">{b.eyebrow}</div>}<h3 style={{ margin: "2px 0 0", fontSize: 18 }}>{b.title}</h3></div>;
  if (b.type === "announcement") { const a = s.announcements.find((x) => x.id === b.announcementId); return <div className="mail-card"><b>{a ? a.title : "Choose an announcement"}</b>{a && <div>{a.body}</div>}</div>; }
  if (b.type === "button") return <div style={{ textAlign: b.align === "center" ? "center" : "left" }}><span className="mail-btn">{b.label}</span></div>;
  if (b.type === "linkList") return <div>{b.title && <b>{b.title}</b>}<ul style={{ margin: 0, paddingLeft: 18 }}>{(b.links || []).filter((l) => l.label).map((l, i) => <li key={i} style={{ color: "var(--link)" }}>{l.label}</li>)}</ul></div>;
  if (b.type === "signature") return <div className="muted">{b.body && <>{b.body}<br /></>}<b style={{ color: "var(--text)" }}>{b.name}</b>{b.role && <><br />{b.role}</>}</div>;
  if (b.type === "divider") return <hr style={{ border: 0, borderTop: "1px solid var(--line)", width: "100%" }} />;
  if (b.type === "spacer") return <div style={{ height: 16 }} />;
  const plain = (b.tone || "plain") === "plain";
  return <div className={plain ? "" : "mail-card"} style={{ whiteSpace: "pre-wrap" }}>{!plain && textStyle(b.tone).eyebrow && <div className="label">{b.eyebrow || DEFAULT_NOTE_EYEBROW}</div>}{b.title && <b>{b.title}</b>}{b.title && b.body ? "\n" : ""}{b.body}</div>;
}

function Preview({ e, html, s }) {
  return (
    <div className="mail">
      <div className="mail-inbox"><b>Tenacity Tutoring</b><span>{e.subject || "Subject line"}</span><span className="muted">{e.preheader || "Inbox preview line"}</span></div>
      {html ? <iframe title="The email as parents get it" srcDoc={html} sandbox="" style={{ display: "block", width: "100%", height: "70vh", border: 0, background: "#fff" }} /> : (
        <>
          <div className="mail-banner">{e.masthead.eyebrow && <small>{e.masthead.eyebrow}</small>}{e.masthead.title || e.subject || "Your headline"}</div>
          <div className="mail-body">{e.blocks.filter(blockRendersInEmail).map((b) => <BlockView key={b.id} b={b} s={s} />)}</div>
          {(e.cta.title || e.cta.body) && <div className="mail-close">{e.cta.eyebrow && <div className="label">{e.cta.eyebrow}</div>}<b>{e.cta.title}</b><div>{e.cta.body}</div>{e.cta.label && <div style={{ marginTop: 8 }}><span className="mail-btn">{e.cta.label}</span></div>}</div>}
        </>
      )}
    </div>
  );
}

export default function EmailComposer({ id, onClose, onCopy }) {
  const { s, act, sample, me } = useStore();
  const saved = s.emails.find((x) => x.id === id);
  const [e, setE] = useState(() => ({ ...blankEmail(id), ...saved }));
  const [dirty, setDirty] = useState(false);
  const [unsaved, setUnsaved] = useState(false);
  const [html, setHtml] = useState("");
  const [modal, setModal] = useState(null);
  const [adding, setAdding] = useState(false);
  const [test, setTest] = useState((me && me.email) || "");
  const latest = useRef({ e, dirty }), turn = useRef(0), edits = useRef(0);
  latest.current = { e, dirty };
  const sent = e.status !== "draft";

  const mark = (on) => { latest.current.dirty = on; setDirty(on); };
  const set = (patch) => { edits.current += 1; setUnsaved(false); setE((old) => ({ ...old, ...patch })); setDirty(true); };
  // The draft counts as saved only once a save has worked, and only if nothing was typed while it ran.
  // A save that fails leaves it unsaved, so the next edit or leaving the page tries again.
  const saving = (work) => {
    const at = edits.current;
    return Promise.resolve(work).then((out) => {
      if (out || sample) { if (at === edits.current) mark(false); } else setUnsaved(true);
      return out;
    });
  };
  // Sending, testing and deleting save or remove the draft themselves, so the timed save stands down
  // while they run. If they fail, whatever was unsaved is unsaved again.
  const hold = (work) => {
    const was = latest.current.dirty;
    mark(false);
    return Promise.resolve(work).then((out) => { if (!(out || sample) && was) mark(true); return out; });
  };
  const setBlock = (i, patch) => set({ blocks: e.blocks.map((b, n) => (n === i ? { ...b, ...patch } : b)) });

  // The email as it will really look, from the same renderer that sends it.
  const render = (draft, save) => {
    const mine = ++turn.current;
    const work = act(A.previewEmail(draft, save));
    return (save ? saving(work) : Promise.resolve(work)).then((out) => { if (out && out.html !== undefined && mine === turn.current) setHtml(out.html); });
  };
  useEffect(() => { if (saved) render(e, false); }, []);
  // Saves itself a moment after the typing stops, and redraws the preview.
  useEffect(() => {
    if (!dirty || sent) return undefined;
    const t = setTimeout(() => { render(e, true); }, 1200);
    return () => clearTimeout(t);
  }, [e, dirty]);
  // Leaving with something unsaved saves it on the way out.
  useEffect(() => () => { if (latest.current.dirty) act(A.saveEmail(latest.current.e)); }, []);

  const mail = s.mail || { eligible: Object.keys(s.families).length, optedOut: 0, unusable: 0 };
  const blockers = sent ? [] : draftBlockers(e, { eligible: mail.eligible });
  const wrong = blockProblems(e.blocks);
  const after = (out, then) => { if (out || sample) then(); };

  if (sent) return (
    <>
      <div className="row between wrap" style={{ marginBottom: 16 }}>
        <LinkBtn onClick={onClose}><span className="row" style={{ gap: 2 }}><Icon name="left" size={14} />All emails</span></LinkBtn>
        <Btn onClick={() => onCopy(e)}>Start a new email from this one</Btn>
      </div>
      <div className="grid-2" style={{ alignItems: "flex-start" }}>
        <section className="card pad stack-sm">
          <div className="row" style={{ gap: 8 }}><Status tone={e.status === "sent" ? "green" : ""}>{e.status === "sent" ? "Sent" : e.status === "sending" ? "Sending" : "Not sent"}</Status><span className="muted">{e.when}</span></div>
          <div className="h2">{e.subject || "No subject"}</div>
          {e.status === "sent" && <div>{e.delivered ?? 0} of {people(e.recipients ?? 0)} were emailed.{e.failed ? ` ${e.failed} could not be delivered.` : ""}</div>}
          {e.status === "failed" && <div className="note warn">This email did not go out. Start a new one from it to try again.</div>}
          <p className="muted tiny">A sent email can't be changed. Start a new one from it to reuse the layout.</p>
        </section>
        <section><Preview e={e} html={html} s={s} /></section>
      </div>
    </>
  );

  return (
    <>
      <div className="row between wrap" style={{ marginBottom: 16 }}>
        <LinkBtn onClick={onClose}><span className="row" style={{ gap: 2 }}><Icon name="left" size={14} />All emails</span></LinkBtn>
        <div className="row wrap">
          <span className="muted tiny">Goes to {people(mail.eligible)}{mail.optedOut ? `, ${mail.optedOut} opted out` : ""}{mail.unusable ? `, ${mail.unusable} with no usable email` : ""}</span>
          <Btn tone="primary" icon="send" disabled={blockers.length > 0} onClick={() => setModal("send")}>Send to {people(mail.eligible)}</Btn>
          <Menu items={[{ label: "Delete this draft", icon: "trash", danger: true, run: () => setModal("delete") }]} />
        </div>
      </div>
      {blockers.length > 0 && <p className="muted tiny" style={{ textAlign: "right", marginTop: -8 }}>Before it can send: {blockers.map((b) => b.replace(/\.$/, "")).join(" · ")}</p>}
      <div className="grid-2" style={{ alignItems: "flex-start" }}>
        <div className="stack">
          <section className="card pad stack-sm" style={{ gap: 14 }}>
            <Field label="Subject line"><input className="input" value={e.subject} onChange={(x) => set({ subject: x.target.value })} placeholder="Exam timetables are out, plus a parking change" /></Field>
            <Field label="Inbox preview line" hint="The grey line beside the subject in an inbox."><input className="input" value={e.preheader} onChange={(x) => set({ preheader: x.target.value })} /></Field>
            <div className="row wrap" style={{ alignItems: "flex-start" }}>
              <div style={{ flex: "1 1 160px" }}><Field label="Small label in the banner"><input className="input" value={e.masthead.eyebrow} onChange={(x) => set({ masthead: { ...e.masthead, eyebrow: x.target.value } })} /></Field></div>
              <div style={{ flex: "2 1 220px" }}><Field label="Headline in the banner" hint="Leave empty to use the subject line."><input className="input" value={e.masthead.title} onChange={(x) => set({ masthead: { ...e.masthead, title: x.target.value } })} /></Field></div>
            </div>
          </section>
          <section>
            <div className="section-head"><h2 className="h2">What's in it</h2></div>
            <div className="card">
              {e.blocks.length === 0 && <div className="li muted">Nothing in this email yet. Add a block below.</div>}
              {e.blocks.map((b, i) => (
                <div key={b.id} className="li wrap" style={{ alignItems: "flex-start" }}>
                  <span className="label" style={{ flex: "0 0 96px", paddingTop: 9 }}>{blockTypeLabel(b)}</span>
                  <div className="grow stack-sm" style={{ gap: 8 }}>
                    <BlockFields b={b} set={(patch) => setBlock(i, patch)} s={s} />
                    {wrong.filter((p) => p.id === b.id).map((p) => <span key={p.field} className="tiny red">{p.message}</span>)}
                    {!wrong.some((p) => p.id === b.id) && !blockRendersInEmail(b) && <span className="muted tiny">Empty, so it is left out of the email.</span>}
                  </div>
                  <span className="row" style={{ gap: 0 }}>
                    <IconBtn icon="up" label="Move up" disabled={i === 0} onClick={() => set({ blocks: moveBlock(e.blocks, i, -1) })} />
                    <IconBtn icon="down" label="Move down" disabled={i === e.blocks.length - 1} onClick={() => set({ blocks: moveBlock(e.blocks, i, 1) })} />
                    <IconBtn icon="x" label="Remove" onClick={() => set({ blocks: e.blocks.filter((_, n) => n !== i) })} />
                  </span>
                </div>
              ))}
              <div className="card-foot" style={{ justifyContent: "flex-start", flexWrap: "wrap" }}>
                {!adding ? <Btn size="sm" icon="plus" onClick={() => setAdding(true)}>Add a block</Btn> : <>
                  {BLOCK_TYPES.map((t) => <Btn key={t.id} size="sm" title={t.hint} onClick={() => { set({ blocks: [...e.blocks, newBlock(t.id)] }); setAdding(false); }}>{t.label}</Btn>)}
                  <LinkBtn onClick={() => setAdding(false)}>Cancel</LinkBtn>
                </>}
              </div>
            </div>
          </section>
          <section className="card pad stack-sm" style={{ gap: 14 }}>
            <div><div className="h2">Closing panel</div><span className="muted tiny">The dark panel at the bottom of every email.</span></div>
            <div className="row wrap" style={{ alignItems: "flex-start" }}>
              <div style={{ flex: "1 1 160px" }}><Field label="Small label"><input className="input" value={e.cta.eyebrow} onChange={(x) => set({ cta: { ...e.cta, eyebrow: x.target.value } })} /></Field></div>
              <div style={{ flex: "2 1 220px" }}><Field label="Title"><input className="input" value={e.cta.title} onChange={(x) => set({ cta: { ...e.cta, title: x.target.value } })} /></Field></div>
            </div>
            <Field label="Text"><input className="input" value={e.cta.body} onChange={(x) => set({ cta: { ...e.cta, body: x.target.value } })} /></Field>
            <div className="row wrap" style={{ alignItems: "flex-start" }}>
              <div style={{ flex: "1 1 160px" }}><Field label="Button text" hint="Leave empty for no button."><input className="input" value={e.cta.label} onChange={(x) => set({ cta: { ...e.cta, label: x.target.value } })} /></Field></div>
              <div style={{ flex: "2 1 220px" }}><Field label="Button link"><input className="input" value={e.cta.url} onChange={(x) => set({ cta: { ...e.cta, url: x.target.value } })} placeholder="https://" /></Field></div>
            </div>
          </section>
          <section className="card pad stack-sm">
            <div className="field">Send yourself a test<div className="row"><input className="input" value={test} onChange={(x) => setTest(x.target.value)} aria-label="Test address" /><Btn disabled={!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(test.trim()) || !e.subject.trim()} onClick={() => { hold(act(A.testEmail(e, test.trim()), `Test sent to ${test.trim()}`)); }}>Send test</Btn></div><span className="muted tiny" style={{ fontWeight: 400 }}>Goes to this one address. Parents are not emailed.</span></div>
          </section>
        </div>
        <section style={{ position: "sticky", top: 24 }}>
          <div className="section-head"><h2 className="h2">Preview</h2><span className="muted tiny">{unsaved && dirty ? "Not saved. It saves when you next type, or when you leave this page." : dirty ? "Saving…" : html ? "Saved. This is the email parents get." : sample ? "" : "A rough sketch until the first save."}</span></div>
          <Preview e={e} html={html} s={s} />
        </section>
      </div>
      {modal === "send" && <Confirm title={`Send to ${people(mail.eligible)}?`} text={`"${e.subject}" goes to every parent's email now. It can't be unsent.`} confirm="Send the email" onConfirm={() => { hold(act(A.sendEmail(e), "Email sent to every parent")).then((out) => after(out, onClose)); }} onClose={() => setModal(null)} />}
      {modal === "delete" && <Confirm danger title="Delete this draft?" text="The draft is deleted for good. Nothing has been sent." confirm="Delete the draft" onConfirm={() => { hold(act(A.deleteEmail(e.id), "Draft deleted")).then((out) => after(out, onClose)); }} onClose={() => setModal(null)} />}
    </>
  );
}
