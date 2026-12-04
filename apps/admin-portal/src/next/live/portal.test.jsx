// The redesigned portal on live-shaped data: what the pages are given, and that
// every page, drawer and button holds up when records are thin or missing.
import { fireEvent, render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import App from "../App.jsx";
import { A, Ctx, health, setRemotes, staffClasses, staffHours, termAmount, termRunRows } from "../store.jsx";
import { setCalendar } from "./calendar";
import { CAN } from "./capabilities";
import { remotes } from "./commands";
import { shape } from "./shape";
import { HOLIDAYS, IN_TERM, rawData } from "./testData";

Element.prototype.scrollTo = () => {};
setRemotes(remotes);

function portal(now) {
  const s = shape({ ...rawData(), me: { uid: "admin-1", name: "Avery" }, can: CAN }, now);
  setCalendar(s, { name: "Avery" });
  return s;
}
const store = (s, act = () => Promise.resolve({})) => ({ s, act, toast: () => {}, toasts: [], closeToast: () => {}, busy: 0, refresh: () => {}, reset: () => {}, sample: false, me: { name: "Avery" }, signOut: () => {} });
const show = (s, path, act) => render(<Ctx.Provider value={store(s, act)}><MemoryRouter initialEntries={[path]}><App /></MemoryRouter></Ctx.Provider>);
const ODD = /NaN|undefined|\bnull\b|\[object/;
const text = () => document.body.textContent;

describe("what the pages are given", () => {
  const s = portal(IN_TERM);

  it("groups students under their family and keeps the ones with no family", () => {
    const fam = Object.values(s.families).find((f) => f.email === "pia@example.test");
    expect(fam.studentIds.sort()).toEqual(["student-1", "student-2"]);
    expect(fam.tokens).toBe(2);
    expect(s.students["student-4"]).toBeTruthy();
  });

  it("drops enrolled ids that have no student behind them", () => {
    const y11 = s.classes.find((c) => c.id === "class-thu");
    expect(y11.enrolled).toEqual(["student-3"]);
    expect(y11.y11).toBe(true);
  });

  it("reads this week's roll for each class", () => {
    expect(s.clock.week).toBe(3);
    const tue = s.week["class-tue"];
    expect(tue.missing).toBeFalsy();
    expect(tue.oneOff).toContain("student-3");
    expect(s.week["class-thu"].missing).toBe(true);
  });

  it("lists the rolls already held, newest first, with who took them", () => {
    const mon = s.rolls["class-mon"];
    expect(mon.map((r) => r.week)).toEqual([3, 2, 1]);
    expect(mon[1].tutors).toEqual(["tutor-2"]);
    expect(mon[2].people.find((p) => p.id === "student-2").here).toBe(false);
    expect(s.rolls["class-tue"][0].cancelled).toBe(true);
  });

  it("marks an invoice overdue from its due date and files it under its term", () => {
    const late = s.invoices.find((i) => i.id === "inv-late");
    expect(late.status).toBe("overdue");
    expect(late.days).toBe(14);
    expect(late.term).toBe("Term 1 2030");
    expect(late.xero).toBe("none");
    expect(s.invoices.find((i) => i.id === "draft-1").status).toBe("draft");
  });

  it("keeps an invoice whose family has gone, under a family marked as left", () => {
    const orphan = s.invoices.find((i) => i.id === "inv-orphan");
    expect(s.families[orphan.familyId].former).toBe(true);
  });

  it("lines survey answers up with their statements and leaves out 'not sure'", () => {
    const r = s.survey.find((x) => x.id === "survey-1");
    expect(s.surveyMeta.statements).toHaveLength(7);
    expect(r.agree).toEqual([1, 1, null, 0, 1, 1, 0]);
    expect(r.year).toBe("Years 9-10");
    expect(r.use).toBe("Regularly");
    expect(s.survey.find((x) => x.id === "survey-2").nps).toBeNull();
  });

  it("puts enquiries and enrolment forms in one queue, and links an accepted form to its family", () => {
    expect(s.queue.map((q) => q.id).sort()).toEqual(["enrol-1", "enrol-2", "enrol-3", "lead-1", "lead-2"]);
    const done = s.queue.find((q) => q.id === "enrol-2");
    expect(done.status).toBe("enrolled");
    expect(s.families[done.familyId].email).toBe("pia@example.test");
    expect(done.wants.map((w) => w.classId)).toEqual(["class-mon"]);
  });

  it("prices a term the same whether or not a child with no class is listed first", () => {
    const fam = Object.values(s.families).find((f) => f.email === "pia@example.test");
    const before = termAmount(s, fam.id, 10);
    const extra = { ...s, students: { ...s.students, idle: { id: "idle", first: "Idle", last: "Child", year: 7, familyId: fam.id } }, families: { ...s.families, [fam.id]: { ...fam, studentIds: ["idle", ...fam.studentIds] } } };
    expect(before).toBeGreaterThan(0);
    expect(termAmount(extra, fam.id, 10)).toBe(before);
  });

  it("shows an enrolment form as called once the parent has been phoned", () => {
    const raw = rawData();
    const form = raw.enrolments.find((e) => e.id === "enrol-1");
    form.contactedAt = { seconds: 1893456000, nanoseconds: 0 };
    const called = shape({ ...raw, me: { uid: "admin-1", name: "Avery" }, can: CAN }, IN_TERM);
    expect(s.queue.find((q) => q.id === "enrol-1").status).toBe("new");
    expect(called.queue.find((q) => q.id === "enrol-1").status).toBe("called");
  });

  it("counts a student a parent reported away, who is taken off the roll with no mark", () => {
    const week3 = s.rolls["class-mon"].find((r) => r.week === 3);
    expect(week3.people.map((p) => [p.id, p.here])).toEqual([["student-1", true], ["student-2", false]]);
  });

  it("does not count a student as away before the first roll they were on", () => {
    const raw = rawData();
    raw.classes.find((c) => c.id === "class-mon").enrolledStudents.push("student-3");
    const joined = shape({ ...raw, me: { uid: "admin-1", name: "Avery" }, can: CAN }, IN_TERM);
    expect(joined.rolls["class-mon"].every((r) => !r.people.some((p) => p.id === "student-3"))).toBe(true);
    expect(joined.students["student-3"].att).toEqual(s.students["student-3"].att);
  });

  it("pays a tutor for how long each class runs, not one hour a class", () => {
    const longer = { ...s, classes: s.classes.map((c) => (c.id === "class-mon" ? { ...c, endTime: "17:30" } : c)) };
    expect(staffHours(longer)["tutor-1"]).toBe(staffHours(s)["tutor-1"] + 0.5);
    expect(staffClasses(longer)).toEqual(staffClasses(s));
  });

  it("leaves off only the panels that need website and app analytics", () => {
    expect(Object.keys(s.can).filter((k) => !s.can[k]).sort()).toEqual(["appActivity", "funnel", "journey", "payHints"]);
  });

  it("checks its own records for what is not working, and makes nothing up", () => {
    const lines = health(s);
    expect(lines.map((h) => h.id)).toEqual(["enquiry", "xero", "email", "rolls", "terms"]);
    expect(lines.find((h) => h.id === "xero")).toMatchObject({ ok: false, go: "/money" });
    expect(lines.find((h) => h.id === "email").text).toBe("The last email reached all 2 parents");
    expect(lines.find((h) => h.id === "rolls")).toMatchObject({ ok: false, text: "1 class has no roll this week, so tutors can't mark it" });
    expect(lines.find((h) => h.id === "terms")).toMatchObject({ ok: true, text: "Term 2 2030 has its dates" });
  });

  it("prices a Year 11 class by the class, not by the hour", () => {
    const rows = termRunRows(s, 10);
    const quill = rows.find((r) => r.f.email === "quinn@example.test");
    expect(quill.amount).toBe(1300);
    expect(quill.off).toBe(0);
    const ext = { ...s, classes: s.classes.map((c) => (c.id === "class-thu" ? { ...c, name: "Year 11 Maths Extension 1" } : c)) };
    expect(termRunRows(ext, 10).find((r) => r.f.email === "quinn@example.test").amount).toBe(1000);
  });

  it("suggests one discount an hour for a family, and takes it off only while ticked", () => {
    const parker = termRunRows(s, 10).find((r) => r.f.email === "pia@example.test");
    expect(parker.amount).toBe(2000 - parker.off);
    expect(parker.off).toBe(200);
    const skipped = termRunRows({ ...s, run: { ...s.run, skip: [`disc-${parker.f.id}`] } }, 10).find((r) => r.f.id === parker.f.id);
    expect(skipped.amount).toBe(2000);
    expect(skipped.lines.every((l) => l.unit > 0)).toBe(true);
  });

  it("aims the invoice run at next term, and at the coming term in the holidays", () => {
    expect(s.run).toMatchObject({ termId: "2030_T2", sent: false, count: 0 });
    const raw = rawData();
    raw.terms.find((t) => t.id === "2030_T2").invoicesGeneratedAt = { seconds: 1, nanoseconds: 0 };
    expect(shape({ ...raw, me: { uid: "admin-1", name: "Avery" }, can: CAN }, HOLIDAYS).run).toMatchObject({ termId: "2030_T2", sent: true });
  });

  it("counts the parents an email can reach, and keeps a draft as the renderer stores it", () => {
    expect(s.mail).toMatchObject({ eligible: 3, optedOut: 0, unusable: 0 });
    const draft = s.emails.find((e) => e.status === "draft");
    expect(draft.subject).toBe("");
    expect(draft.masthead.eyebrow).toBe("Weekly family update");
    expect(draft.cta.title).toBeTruthy();
  });

  it("shows the standing timetable in the holidays, with no week running", () => {
    const h = portal(HOLIDAYS);
    expect(h.clock.week).toBeFalsy();
    expect(Object.values(h.week).every((w) => w.missing)).toBe(true);
    expect(h.rolls["class-mon"].map((r) => r.week)).toEqual([4, 3, 2, 1]);
  });
});

describe.each([["in term", IN_TERM], ["in the holidays", HOLIDAYS]])("every screen, %s", (_name, now) => {
  const s = portal(now);
  const PAGES = ["/today", "/new", "/families", "/classes", "/money", "/roster", "/announcements", "/reports", "/settings"];
  const quiet = () => vi.spyOn(console, "error").mockImplementation(() => {});
  const real = (spy) => spy.mock.calls.map((c) => `${c[0]} ${c[1] || ""}`).filter((x) => !/not wrapped in act|Not implemented: navigation/.test(x));

  it("renders every page, family, class, enquiry and report with nothing broken on screen", () => {
    const paths = [
      ...PAGES,
      ...["overview", "income", "owing", "attendance", "classes", "students", "pipeline", "feedback"].map((t) => `/reports?tab=${t}`),
      ...Object.keys(s.families).map((id) => `/families/${id}`),
      ...s.classes.map((c) => `/classes?c=${c.id}`),
      ...s.queue.map((q) => `/new/${q.id}`),
    ];
    const bad = [];
    paths.forEach((path) => {
      const spy = quiet();
      const view = show(s, path);
      document.querySelectorAll(".page [role=tab], .seg button").forEach((b) => fireEvent.click(b));
      if (ODD.test(text())) bad.push(`${path}: ${(text().match(/.{30}(NaN|undefined|null|\[object).{30}/) || [""])[0]}`);
      if (!document.querySelector(".page h1, .page .h1")) bad.push(`${path}: no page heading`);
      view.unmount();
      real(spy).forEach((e) => bad.push(`${path}: ${e.slice(0, 200)}`));
      spy.mockRestore();
    });
    expect(bad).toEqual([]);
  });

  it("survives a click on every button, and on every button of whatever that opens", () => {
    URL.createObjectURL = () => "blob:test"; URL.revokeObjectURL = () => {};
    window.open = () => ({ location: {}, close() {} });
    const fam = Object.values(s.families).sort((a, b) => b.studentIds.length - a.studentIds.length)[0];
    const paths = [...PAGES, `/families/${fam.id}`, "/classes?c=class-mon", "/new/lead-1", "/new/enrol-1"];
    const INNER = "[role=dialog] button, [role=menu] button, .menu button";
    const bad = [];
    paths.forEach((path) => {
      const first = show(s, path);
      const count = document.querySelectorAll("button").length;
      first.unmount();
      for (let i = 0; i < count; i += 1) {
        const spy = quiet();
        const view = show(s, path);
        const b = document.querySelectorAll("button")[i];
        const label = b ? (b.textContent || b.getAttribute("aria-label") || "").slice(0, 30) : "";
        if (b) fireEvent.click(b);
        const inner = document.querySelectorAll(INNER).length;
        for (let k = 0; k < inner; k += 1) { const x = document.querySelectorAll(INNER)[k]; if (x && !x.disabled) fireEvent.click(x); }
        if (ODD.test(text())) bad.push(`${path} [${label}]: ${(text().match(/.{30}(NaN|undefined|null|\[object).{30}/) || [""])[0]}`);
        view.unmount();
        real(spy).forEach((e) => bad.push(`${path} [${label}]: ${e.slice(0, 200)}`));
        spy.mockRestore();
      }
    });
    expect([...new Set(bad)]).toEqual([]);
  }, 120000);
});

describe("what an admin does", () => {
  it("has a backend call behind every action a page can take, bar the ones still switched off", () => {
    const loose = Object.keys(A).filter((name) => !remotes[name]);
    // `cover` is only ever a step inside the time-off actions, which have their own calls.
    expect(loose.sort()).toEqual(["cover"]);
  });

  it("marks a student away from the class drawer", () => {
    const s = portal(IN_TERM);
    const act = vi.fn(() => Promise.resolve({}));
    show(s, "/classes?c=class-tue", act);
    const away = [...document.querySelectorAll("button")].find((b) => /away/i.test(b.textContent || b.getAttribute("aria-label") || ""));
    expect(away).toBeTruthy();
    fireEvent.click(away);
    const confirm = [...document.querySelectorAll("[role=dialog] button")].find((b) => /away|confirm|save|mark/i.test(b.textContent));
    if (confirm && !act.mock.calls.length) fireEvent.click(confirm);
    expect(act).toHaveBeenCalled();
    expect(typeof act.mock.calls[0][0].remote).toBe("function");
  });

  it("offers reminders, the pay week and the term run, and hides the analytics panels", () => {
    const s = portal(IN_TERM);
    show(s, "/money");
    expect(text()).toMatch(/Term 2 invoice run/);
    document.body.innerHTML = "";
    show(s, "/roster");
    expect(text()).toMatch(/Mark week paid/);
    document.body.innerHTML = "";
    show(s, "/reports");
    expect(text()).not.toMatch(/From a website visit to a seat|Where the registration form loses people/);
  });

  it("reminds the families holding tokens from the Families list", () => {
    const s = portal(IN_TERM);
    const act = vi.fn(() => Promise.resolve({}));
    show(s, "/families", act);
    fireEvent.click([...document.querySelectorAll("[role=tab], .seg button")].find((b) => /Has tokens/.test(b.textContent)));
    fireEvent.click([...document.querySelectorAll("button")].find((b) => /Remind them to use them/.test(b.textContent)));
    expect(typeof act.mock.calls[0][0].remote).toBe("function");
  });

  it("asks before the term run sends, and sends the rows on screen", () => {
    const s = portal(IN_TERM);
    const act = vi.fn(() => Promise.resolve({}));
    show(s, "/money", act);
    const tab = [...document.querySelectorAll("[role=tab]")].find((b) => /invoice run/.test(b.textContent));
    fireEvent.click(tab);
    expect(text()).toMatch(/A Year 11 class is \$130/);
    fireEvent.click([...document.querySelectorAll("button")].find((b) => /^Send 2 invoices$/.test(b.textContent)));
    expect(act).not.toHaveBeenCalled();
    const total = termRunRows(s, 10).reduce((n, r) => n + r.amount, 0);
    expect(text()).toContain(`2 families are invoiced $${total.toLocaleString("en-AU")} in total`);
    fireEvent.click([...document.querySelectorAll("[role=dialog] button")].find((b) => /^Send 2 invoices$/.test(b.textContent)));
    expect(typeof act.mock.calls[0][0].remote).toBe("function");
  });

  it("keeps a draft email unsaved when the save fails, and saves it on the way out", async () => {
    vi.useFakeTimers();
    try {
      const s = portal(IN_TERM);
      const act = vi.fn(() => Promise.resolve(null));
      const page = show(s, "/announcements", act);
      fireEvent.click([...document.querySelectorAll("[role=tab]")].find((b) => /Email to parents/.test(b.textContent)));
      fireEvent.click([...document.querySelectorAll("[role=button]")].find((b) => /No subject yet/.test(b.textContent)));
      act.mockClear();
      fireEvent.change(document.querySelector("input[placeholder^='Exam timetables']"), { target: { value: "Holiday hours" } });
      await vi.advanceTimersByTimeAsync(1300);
      expect(act).toHaveBeenCalledTimes(1);
      expect(text()).toMatch(/Not saved\./);
      page.unmount();
      expect(act).toHaveBeenCalledTimes(2);
    } finally { vi.useRealTimers(); }
  });

  it("opens a draft email in the composer, and says what is missing before it can send", () => {
    const s = portal(IN_TERM);
    const act = vi.fn(() => Promise.resolve({}));
    show(s, "/announcements", act);
    fireEvent.click([...document.querySelectorAll("[role=tab]")].find((b) => /Email to parents/.test(b.textContent)));
    fireEvent.click([...document.querySelectorAll("[role=button]")].find((b) => /No subject yet/.test(b.textContent)));
    expect(text()).toMatch(/Subject line/);
    expect(text()).toMatch(/Before it can send: Add a subject/);
    expect(text()).toMatch(/Goes to 3 parents/);
    const send = [...document.querySelectorAll("button")].find((b) => /^Send to 3 parents$/.test(b.textContent));
    expect(send.disabled).toBe(true);
    fireEvent.click([...document.querySelectorAll("button")].find((b) => /Add a block/.test(b.textContent)));
    fireEvent.click([...document.querySelectorAll("button")].find((b) => b.textContent === "Button"));
    expect(text()).toMatch(/Add a label\./);
    expect(ODD.test(text())).toBe(false);
  });
});
