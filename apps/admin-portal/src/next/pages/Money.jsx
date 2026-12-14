import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { A, CAL, byNewest, payHint, termRunRows, useStore } from "../store.jsx";
import { Confirm, InvoiceDrawer, InvoiceModal, MarkPaidModal } from "../dialogs.jsx";
import { Avatar, Btn, Empty, Seg, Status, Tabs, money } from "../ui.jsx";

const sum = (list) => list.reduce((n, i) => n + i.amount, 0);
const isOpen = (i) => i.status === "unpaid" || i.status === "overdue";
const stop = (fn) => (e) => { e.stopPropagation(); fn(); };

function Owed({ onPay, onOpen }) {
  const { s, act } = useStore();
  const [picked, setPicked] = useState([]);
  const list = s.invoices.filter(isOpen).sort((a, b) => (b.days || 0) - (a.days || 0));
  const toggle = (id) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const ids = picked.filter((id) => list.some((i) => i.id === id));
  if (!list.length) return <div className="card"><Empty good title="Nobody owes anything">Every invoice is paid.</Empty></div>;
  return (
    <>
      <section className="card">
        {s.can.remind && <div className="li th">
          <label className="row grow" style={{ cursor: "pointer" }}>
            <input type="checkbox" className="check" checked={ids.length === list.length} onChange={(e) => setPicked(e.target.checked ? list.map((i) => i.id) : [])} />
            {ids.length ? `${ids.length} selected, ${money(sum(list.filter((i) => ids.includes(i.id))))}` : "Select all"}
          </label>
          <Btn size="sm" disabled={!ids.length} onClick={() => { act(A.remind(ids), "Reminders sent"); setPicked([]); }}>Send a reminder now</Btn>
        </div>}
        {list.map((i) => {
          const f = s.families[i.familyId];
          const hint = payHint(i);
          return (
            <div key={i.id} className="li wrap click" role="button" tabIndex={0} onClick={() => onOpen(i.id)} onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); onOpen(i.id); } }}>
              {s.can.remind && <input type="checkbox" className="check" checked={ids.includes(i.id)} onClick={(e) => e.stopPropagation()} onChange={() => toggle(i.id)} aria-label={`Select invoice ${i.no}`} />}
              <Avatar name={f.name} />
              <div className="grow">
                <span style={{ fontWeight: 700 }}>{f.name} family</span><span className="muted"> · invoice {i.no}</span>
                <br /><span className="muted tiny">{i.reminders ? `${i.reminders} ${i.reminders === 1 ? "reminder" : "reminders"} sent, last ${i.lastReminder}` : "No reminder yet"}{f.phone && <> · <a href={`tel:${f.phone.replace(/\s/g, "")}`} onClick={(e) => e.stopPropagation()}>{f.phone}</a></>}</span>
                {hint && <div className={`tiny ${hint.tone}`} style={{ fontWeight: 600, marginTop: 2 }}>{hint.text}</div>}
              </div>
              <span style={{ flex: "0 0 150px" }}><Status tone={i.status === "overdue" ? "red" : "amber"}>{i.status === "overdue" ? `Overdue ${i.days} days` : `Due ${i.due}`}</Status></span>
              <span style={{ flex: "0 0 80px", textAlign: "right", fontWeight: 700 }}>{money(i.amount)}</span>
              <Btn size="sm" onClick={stop(() => onPay(i.id))}>Mark paid</Btn>
            </div>
          );
        })}
      </section>
      <p className="muted tiny" style={{ marginTop: 12 }}>The app reminds families by itself: a week before the due date, on the day, then every week while overdue.{s.can.payHints ? " What each family did with the invoice in the app shows under their name, so you know what the call is about." : ""}</p>
    </>
  );
}

function All({ onOpen }) {
  const { s } = useStore();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("all");
  const [xero, setXero] = useState("");
  const needle = q.trim().toLowerCase();
  const count = (k) => s.invoices.filter((i) => i.status === k).length;
  const list = [...s.invoices].sort(byNewest).filter((i) => (status === "all" || i.status === status) && (!xero || i.xero === xero) && (!needle || (s.families[i.familyId].name + s.families[i.familyId].parent + i.no + i.term + s.families[i.familyId].studentIds.map((x) => s.students[x].first).join(" ")).toLowerCase().includes(needle)));
  return (
    <div className="stack-sm">
      <div className="row wrap">
        <input className="input" style={{ width: 280 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search number, family or student" aria-label="Search invoices" />
        <Seg value={status} onChange={setStatus} options={[{ value: "all", label: "All" }, { value: "unpaid", label: "Unpaid", count: count("unpaid") }, { value: "overdue", label: "Overdue", count: count("overdue") }, { value: "paid", label: "Paid" }, { value: "draft", label: "Drafts", count: count("draft") }]} />
        <select className="input" style={{ width: 150 }} value={xero} onChange={(e) => setXero(e.target.value)} aria-label="Xero"><option value="">Xero: any</option><option value="synced">In Xero</option><option value="none">Not in Xero</option></select>
      </div>
      <section className="card" style={{ overflow: "auto", maxHeight: 600 }}>
        {list.map((i) => (
          <button key={i.id} type="button" className="li click" onClick={() => onOpen(i.id)}>
            <span style={{ flex: "0 0 44px" }} className="muted">{i.no}</span>
            <div className="grow"><span style={{ fontWeight: 600 }}>{s.families[i.familyId].name} family</span><span className="muted hide-sm"> · {i.term}</span></div>
            <span className="hide-sm muted tiny" style={{ flex: "0 0 90px" }}>{i.xero === "synced" ? "In Xero" : "Not in Xero"}</span>
            <span style={{ flex: "0 0 80px", textAlign: "right", fontWeight: 600 }}>{money(i.amount)}</span>
            <span style={{ flex: "0 0 120px", textAlign: "right" }}>{i.status === "paid" ? <span className="muted">Paid {i.paidOn}</span> : i.status === "draft" ? <Status>Draft</Status> : <Status tone={i.status === "overdue" ? "red" : "amber"}>{i.status === "overdue" ? "Overdue" : "Unpaid"}</Status>}</span>
          </button>
        ))}
        {list.length === 0 && <Empty title="No invoice matches">Try a family name or an invoice number.</Empty>}
      </section>
    </div>
  );
}

function TermRun() {
  const { s, act } = useStore();
  const [asking, setAsking] = useState(false);
  const every = termRunRows(s, CAL.nextWeeks);
  const rows = every.filter((r) => r.send), held = every.filter((r) => !r.ready);
  const total = rows.reduce((n, r) => n + r.amount, 0);
  const saved = rows.reduce((n, r) => n + (r.useDisc ? r.off : 0) + (r.useRef ? r.ref : 0), 0);
  if (s.run.sent) return <section className="card pad">{CAL.nextTerm} invoices are out{s.run.count ? `: ${s.run.count} ${s.run.count === 1 ? "family was" : "families were"} invoiced ${money(s.run.total)} in total` : ""}. Each family was told in the app, and Xero emails them its copy. They are under All invoices.</section>;
  return (
    <div className="cols">
      <section className="card" style={{ overflow: "auto", maxHeight: 640 }}>
        <div className="li th"><span style={{ flex: "1 1 150px" }}>Family</span><span style={{ flex: "2 1 250px" }}>Discounts to apply</span><span style={{ flex: "0 0 80px", textAlign: "right" }}>{CAL.nextTerm}</span></div>
        {rows.map((r) => (
          <div key={r.f.id} className="li wrap">
            <span style={{ flex: "1 1 150px" }}><Link to={`/families/${r.f.id}`}>{r.f.name}</Link><span className="muted tiny"> · {r.n} {r.n === 1 ? "class" : "classes"} a week</span></span>
            <span className="row wrap" style={{ flex: "2 1 250px", gap: "4px 16px" }}>
              {r.off > 0 && <label className="row" style={{ cursor: "pointer", gap: 7 }}><input type="checkbox" className="check" checked={r.useDisc} onChange={() => act(A.runSkip(`disc-${r.f.id}`))} />{r.label}, {money(r.off)} off</label>}
              {r.ref > 0 && <label className="row" style={{ cursor: "pointer", gap: 7 }}><input type="checkbox" className="check" checked={r.useRef} onChange={() => act(A.runSkip(`ref-${r.f.id}`))} />Referral reward, {money(r.ref)} off</label>}
              {!r.off && !r.ref && <span className="muted tiny">None</span>}
              {r.covered && <span className="muted tiny">Rewards cover the whole term, so this invoice is $0 and already paid.</span>}
            </span>
            <span style={{ flex: "0 0 80px", textAlign: "right", fontWeight: 600 }}>{money(r.amount)}</span>
          </div>
        ))}
      </section>
      <section className="card pad stack-sm" style={{ position: "sticky", top: 24 }}>
        <h2 className="h2">{CAL.nextTerm}, {CAL.nextWeeks} weeks</h2>
        <div className="kv">
          <span>Invoices</span><span>{rows.length}, one a family</span>
          <span>Discounts</span><span>{money(saved)} off</span>
          <span>Total</span><span style={{ fontWeight: 700 }}>{money(total)}</span>
          <span>Due</span><span>Before week 1</span>
        </div>
        {held.length > 0 && <div className="note warn">{held.map((r) => r.f.name).join(", ")} {held.length === 1 ? "has" : "have"} no parent login, so {held.length === 1 ? "it is" : "they are"} left out. Invoice {held.length === 1 ? "that family" : "them"} by hand with New invoice.</div>}
        <p className="muted tiny">Years 5 to 6 are $60 a lesson and Years 7 to 10 are $70. A Year 11 class is $130, or $100 for Extension 1. A class with its own price, set on the class, is charged that instead. A second child or a second hour is $10 an hour off, never both on the same hour. Discounts are suggested here and nothing is applied until you send, so untick any that shouldn't apply.</p>
        <div><Btn tone="primary" disabled={!rows.length} onClick={() => setAsking(true)}>Send {rows.length} {rows.length === 1 ? "invoice" : "invoices"}</Btn></div>
        {asking && <Confirm title={`Send ${rows.length} ${CAL.nextTerm} ${rows.length === 1 ? "invoice" : "invoices"}?`} text={`${rows.length} ${rows.length === 1 ? "family is" : "families are"} invoiced ${money(total)} in total. Each one is told in the app straight away and Xero emails them its copy. This can't be undone in one go: a wrong invoice has to be fixed or deleted one at a time.`} confirm={`Send ${rows.length} ${rows.length === 1 ? "invoice" : "invoices"}`} danger={false} onConfirm={() => act(A.sendTermRun(), `${rows.length} ${CAL.nextTerm} invoices sent`)} onClose={() => setAsking(false)} />}
      </section>
    </div>
  );
}

// A date from the Xero check, as Sydney sees it.
const xeroDay = (iso) => new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "long", timeZone: "Australia/Sydney" }).format(new Date(iso));
const SOON_MS = 14 * 24 * 60 * 60 * 1000;

// What the top of the Xero tab says, from the connection check.
export function xeroBanner(x, sample) {
  const how = sample ? "Invoices are copied to Xero when they are sent, and payments are matched there." : "Invoices are copied to Xero when they are sent. Payments are recorded in Xero by hand.";
  if (!x) return { title: "Checking Xero…", text: how };
  if (x.state === "unknown") return { title: "Couldn't check Xero", text: "The check didn't go through, so this can't say whether Xero is connected. Try again in a minute.", retry: true };
  if (x.state === "disconnected") return { title: "Xero is not connected", text: "Invoices won't reach Xero until someone connects it. Sign in with the Xero account that owns the business.", tone: "red", pill: "Not connected", connect: "Connect Xero", off: true };
  if (x.state === "expired") return { title: "Xero has disconnected", text: `It wasn't used for 60 days${x.lastUsedAt ? ` (last on ${xeroDay(x.lastUsedAt)})` : ""}, so Xero signed the portal out. Invoices won't reach Xero until someone reconnects it.`, tone: "red", pill: "Not connected", connect: "Reconnect Xero", off: true };
  if (x.expiresAt && new Date(x.expiresAt) - Date.now() < SOON_MS) return { title: "Xero disconnects soon", text: `Xero signs the portal out on ${xeroDay(x.expiresAt)} unless it is used before then. Sending any invoice keeps it connected, or reconnect now.`, tone: "amber", pill: "Reconnect soon", connect: "Reconnect Xero" };
  return { title: "Xero is connected", text: `${how}${x.lastUsedAt ? ` Last used ${xeroDay(x.lastUsedAt)}.` : ""}`, tone: "green", pill: "Connected" };
}

function Xero({ onOpen }) {
  const { s, act, more, sample } = useStore();
  // The live connection check. The design preview is always connected.
  const [x, setX] = useState(sample || !more?.xero ? { state: "connected" } : null);
  const check = useCallback(() => { if (sample || !more?.xero) return; setX(null); Promise.resolve(more.xero()).then(setX); }, [more, sample]);
  useEffect(() => { check(); }, [check]);
  const b = xeroBanner(x, CAL.sample);
  // Why Xero turned an invoice down on the last send, by invoice.
  const [why, setWhy] = useState({});
  const list = s.invoices.filter((i) => isOpen(i) && i.xero !== "synced");
  const send = () => Promise.resolve(act(A.xeroSync(list.map((i) => i.id)), `${list.length} sent to Xero`)).then((out) => setWhy(Object.fromEntries(((out && out.failures) || []).map((f) => [f.id, f.why]))));
  return (
    <div className="stack-sm">
      <section className="card">
        <div className="li" role="status"><span className="grow"><b style={{ fontWeight: 700 }}>{b.title}</b><br /><span className="muted tiny">{b.text}</span></span>{b.pill && <Status tone={b.tone}>{b.pill}</Status>}</div>
        {(b.connect || b.retry) && (
          <div className="card-foot row" style={{ gap: 8 }}>
            {b.connect && x.reconnectUrl && <a className="btn primary sm" href={x.reconnectUrl} target="_blank" rel="noopener noreferrer">{b.connect}</a>}
            <Btn size="sm" onClick={check}>{b.retry ? "Try again" : "Check again"}</Btn>
            {b.connect && <span className="muted tiny">Xero opens in a new tab. Come back and press Check again when it says it worked.</span>}
          </div>
        )}
      </section>
      {list.length === 0 ? <div className="card"><Empty good title="Everything is in Xero">No unpaid invoice is missing.</Empty></div> : (
        <section className="card">
          <div className="li th"><span className="grow">{list.length} unpaid {list.length === 1 ? "invoice never" : "invoices never"} reached Xero</span><Btn size="sm" tone="primary" disabled={!!b.off} title={b.off ? "Connect Xero first" : undefined} onClick={send}>Send {list.length} to Xero</Btn></div>
          {list.map((i) => (
            <button key={i.id} type="button" className="li click" onClick={() => onOpen(i.id)}>
              <span style={{ flex: "0 0 44px" }} className="muted">{i.no}</span>
              <span className="grow"><span style={{ fontWeight: 600 }}>{s.families[i.familyId].name} family</span>{why[i.id] && <span className="red tiny" style={{ display: "block" }}>Not sent: {why[i.id]}</span>}</span>
              <span style={{ fontWeight: 600 }}>{money(i.amount)}</span>
            </button>
          ))}
          <div className="card-foot"><span className="muted tiny">{CAL.sample ? "Xero emails each invoice to the parent when it arrives. Nothing changes until you press send." : "Sending copies each invoice into Xero. The family already has it in the app, so nothing is emailed. Nothing changes until you press send."}</span></div>
        </section>
      )}
    </div>
  );
}

export default function Money() {
  const { s } = useStore();
  const [tab, setTab] = useState("owed");
  const [paying, setPaying] = useState(null);
  const [open, setOpen] = useState(null);
  const [creating, setCreating] = useState(false);
  const unpaid = s.invoices.filter(isOpen);
  const overdue = unpaid.filter((i) => i.status === "overdue");
  const paid = s.invoices.filter((i) => i.status === "paid" && i.term === CAL.moneyTerm);
  const missing = unpaid.filter((i) => i.xero !== "synced").length;
  return (
    <div className="page">
      <div className="page-head">
        <h1 className="h1">Money</h1>
        <Btn tone="primary" icon="plus" onClick={() => setCreating(true)}>New invoice</Btn>
      </div>
      <section className="card" style={{ marginBottom: 28 }}>
        <div className="facts">
          <div className="fact"><div className="label">Owed</div><div className="num">{money(sum(unpaid))}</div><div className="muted tiny">{unpaid.length} open {unpaid.length === 1 ? "invoice" : "invoices"}</div></div>
          <div className="fact"><div className="label">Overdue</div><div className={`num ${overdue.length ? "red" : ""}`}>{money(sum(overdue))}</div><div className="muted tiny">{overdue.length} past the due date</div></div>
          <div className="fact"><div className="label">{CAL.inTerm ? "Paid this term" : `Paid in ${CAL.moneyTerm || "the last term"}`}</div><div className="num">{money(sum(paid))}</div><div className="muted tiny">{paid.length} invoices</div></div>
        </div>
        <div className="pad stack-sm" style={{ borderTop: "1px solid var(--line)", gap: 12 }}>
          <div className="split" role="img" aria-label={`${CAL.moneyTerm}: ${money(sum(paid))} paid, ${money(sum(unpaid) - sum(overdue))} due, ${money(sum(overdue))} overdue`}>
            <i style={{ flexGrow: sum(paid), background: "var(--green-fill)" }} />
            {sum(unpaid) - sum(overdue) > 0 && <i style={{ flexGrow: sum(unpaid) - sum(overdue), background: "var(--accent)" }} />}
            {sum(overdue) > 0 && <i style={{ flexGrow: sum(overdue), background: "var(--red)" }} />}
          </div>
          <div className="legend">
            <span><i className="dot" style={{ background: "var(--green-fill)" }} />Paid {Math.round((sum(paid) / (sum(paid) + sum(unpaid) || 1)) * 100)}%</span>
            <span><i className="dot" style={{ background: "var(--accent)" }} />Due soon {money(sum(unpaid) - sum(overdue))}</span>
            <span><i className="dot" style={{ background: "var(--red)" }} />Overdue {money(sum(overdue))}</span>
          </div>
        </div>
      </section>
      <Tabs value={tab} onChange={setTab} options={[["owed", `Owed (${unpaid.length})`], ["all", "All invoices"], s.can.termRun && s.run.termId && ["term", `${CAL.nextTerm} invoice run`], ["xero", `Xero${missing ? ` (${missing})` : ""}`]].filter(Boolean)} />
      {tab === "owed" && <Owed onPay={setPaying} onOpen={setOpen} />}
      {tab === "all" && <All onOpen={setOpen} />}
      {tab === "term" && <TermRun />}
      {tab === "xero" && <Xero onOpen={setOpen} />}
      {paying && <MarkPaidModal invoiceId={paying} onClose={() => setPaying(null)} />}
      {open && <InvoiceDrawer invoiceId={open} onClose={() => setOpen(null)} />}
      {creating && <InvoiceModal onClose={() => setCreating(false)} />}
    </div>
  );
}
