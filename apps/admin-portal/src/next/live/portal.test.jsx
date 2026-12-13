// The redesigned portal on live-shaped data: what the pages are given, and that
// every page, drawer and button holds up when records are thin or missing.
import { fireEvent, render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import App from "../App.jsx";
import { ClassModal } from "../dialogs.jsx";
import { A, Ctx, health, setRemotes, staffClasses, staffHours, termAmount, termRunRows } from "../store.jsx";
import { setCalendar } from "./calendar";
import { CAN } from "./capabilities";
import { remotes } from "./commands";
import { shape } from "./shape";
import { HOLIDAYS, IN_TERM, oldRolls, olderAudit, rawData } from "./testData";

Element.prototype.scrollTo = () => {};
setRemotes(remotes);

function portal(now) {
  const s = shape({ ...rawData(), me: { uid: "admin-1", name: "Avery" }, can: CAN }, now);
  setCalendar(s, { name: "Avery" });
  return s;
}
const store = (s, act = () => Promise.resolve({})) => ({ s, act, toast: () => {}, toasts: [], closeToast: () => {}, busy: 0, refresh: () => {}, reset: () => {}, sample: false, me: { name: "Avery" }, signOut: () => {} });
const show = (s, path, act, more) => render(<Ctx.Provider value={{ ...store(s, act), more }}><MemoryRouter initialEntries={[path]}><App /></MemoryRouter></Ctx.Provider>);
const button = (test, within = "button") => [...document.querySelectorAll(within)].find((b) => test.test(b.textContent || ""));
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

  it("looks back at an older term's rolls, and works out who had said they were away", () => {
    const old = shape({ ...rawData(), oldRolls: oldRolls(), me: { uid: "admin-1", name: "Avery" }, can: CAN }, IN_TERM);
    expect(old.rollTerms).toEqual([{ id: "2030_T1", label: "Term 1 2030" }, { id: "2029_T4", label: "Term 4 2029" }]);
    expect(old.rollTerm).toBe("2030_T1");
    const [w3, w2, w1] = old.oldRolls["class-mon"]["2029_T4"];
    expect(w3.people).toEqual([{ id: "student-1", first: "Sam", name: "Sam Parker", here: false, oneOff: false, booked: true }]);
    // Sam was on the roll the week before and the week after, so in week 2 he had reported away.
    expect(w2.people).toEqual([{ id: "student-1", first: "Sam", name: "Sam Parker", here: false, oneOff: false, booked: false }]);
    expect([w2.gone, w2.marked, w1.marked]).toEqual([1, false, true]);
    expect(s.oldRolls["class-mon"]).toEqual({});
  });

  it("lets an absence on an old-style roll be corrected, where the mark was kept off the booking list", () => {
    const docs = oldRolls();
    const [w1] = docs["class-mon"]["2029_T4"];
    // Before marks and bookings were kept apart, an absent student was taken off the list and only marked.
    docs["class-mon"]["2029_T4"][0] = { ...w1, attendance: ["student-gone"], marks: { "student-1": "away" } };
    const old = shape({ ...rawData(), oldRolls: docs, me: { uid: "admin-1", name: "Avery" }, can: CAN }, IN_TERM);
    const week1 = old.oldRolls["class-mon"]["2029_T4"].find((r) => r.week === 1);
    expect(week1.people).toEqual([{ id: "student-1", first: "Sam", name: "Sam Parker", here: false, oneOff: false, booked: true }]);
  });

  it("keeps the whole log in order, names the records and flags the entries not worth a line", () => {
    const full = shape({ ...rawData(), auditOlder: olderAudit(), auditEnd: true, me: { uid: "admin-1", name: "Avery" }, can: CAN }, IN_TERM);
    expect(full.activity.map((a) => a.id)).toEqual(["audit-2", "audit-1", "audit-old-2", "audit-old-1"]);
    expect(full.activityEnd).toBe(true);
    const fix = full.activity.find((a) => a.id === "audit-old-2");
    expect(fix.text).toBe("Avery corrected the week 1 roll for Monday 4:00pm.");
    expect([fix.was, fix.now]).toEqual([[["Sky Parker", "away"]], [["Sky Parker", "here"]]]);
    expect(fix).toMatchObject({ area: "Classes", minor: false, role: "admin", email: "avery@example.test", record: "Roll: Monday 4:00pm" });
    expect(fix.more).toContainEqual(["Class", "Monday 4:00pm"]);
    expect(full.activity.find((a) => a.id === "audit-old-1")).toMatchObject({ minor: true, area: "Reports", text: "Avery downloaded the owing report as CSV." });
    expect(s.activityEnd).toBe(false);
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
    // A copy: the test documents are shared by every test in this file.
    raw.classes = raw.classes.map((c) => (c.id === "class-mon" ? { ...c, enrolledStudents: [...c.enrolledStudents, "student-3"] } : c));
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
    const ext = { ...s, classes: s.classes.map((c) => (c.id === "class-thu" ? { ...c, type: "ex1eng11", courses: ["ex1eng11"] } : c)) };
    expect(termRunRows(ext, 10).find((r) => r.f.email === "quinn@example.test").amount).toBe(1000);
  });

  it("charges a class's own price over the standard one, for weekly and senior classes alike", () => {
    const priced = (price) => ({ ...s, classes: s.classes.map((c) => (c.id === "class-thu" ? { ...c, price } : c)) });
    expect(termRunRows(priced(150), 10).find((r) => r.f.email === "quinn@example.test").amount).toBe(1500);
    expect(termRunRows(priced(0), 10).find((r) => r.f.email === "quinn@example.test")).toMatchObject({ amount: 0, send: false });
  });

  it("reads a class shared by Standard and Advanced as one senior class, outside the weekly seats", () => {
    const raw = rawData();
    raw.classes = [...raw.classes, { id: "class-y11", type: "advmath11", courses: ["stdmath11", "advmath11"], day: "Tuesday", startTime: "19:00", endTime: "21:00", capacity: 8, enrolledStudents: [], tutors: [], price: 120, minStudentsToOpen: 3 }];
    const c = shape({ ...raw, me: { uid: "admin-1", name: "Avery" }, can: CAN }, IN_TERM).classes.find((x) => x.id === "class-y11");
    expect(c).toMatchObject({ y11: true, courses: ["stdmath11", "advmath11"], price: 120, min: 3, end: "9:00pm", cap: 8 });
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

  it("sets up a Year 11 class for two courses, with its length and seats following who it's for", () => {
    const s = portal(IN_TERM);
    const act = vi.fn(() => Promise.resolve({}));
    show(s, "/classes", act);
    fireEvent.click(button(/^New class$/));
    const inDialog = "[role=dialog] button";
    fireEvent.click(button(/^Year 11 or 12$/, inDialog));
    fireEvent.click(button(/^Maths Standard$/, inDialog));
    fireEvent.click(button(/^Maths Advanced$/, inDialog));
    const dialog = document.querySelector("[role=dialog]");
    const [starts, ends] = dialog.querySelectorAll("input[type=time]");
    fireEvent.change(starts, { target: { value: "19:00" } });
    expect(ends.value).toBe("21:00");
    const field = (label) => [...dialog.querySelectorAll("label")].find((l) => l.textContent.startsWith(label)).querySelector("input");
    expect(field("Seats").value).toBe("8");
    fireEvent.change(field("Price per lesson"), { target: { value: "120" } });
    fireEvent.click(button(/^1½ hours$/, inDialog));
    expect(ends.value).toBe("20:30");
    fireEvent.click(button(/^Create class$/, inDialog));
    const made = act.mock.calls[0][0](s).classes.at(-1);
    expect(made).toMatchObject({ startTime: "19:00", endTime: "20:30", cap: 8, courses: ["stdmath11", "advmath11"], price: 120, y11: true });
  });

  it("won't save a class with fewer seats than students enrolled, or one that ends before it starts", () => {
    const s = portal(IN_TERM);
    render(<Ctx.Provider value={store(s)}><MemoryRouter><ClassModal classId="class-mon" onClose={() => {}} /></MemoryRouter></Ctx.Provider>);
    const dialog = document.querySelector("[role=dialog]");
    const save = () => button(/^Save$/, "[role=dialog] button");
    const seats = [...dialog.querySelectorAll("label")].find((l) => l.textContent.startsWith("Seats")).querySelector("input");
    const n = s.classes.find((c) => c.id === "class-mon").enrolled.length;
    fireEvent.change(seats, { target: { value: String(n - 1) } });
    expect(save().disabled).toBe(true);
    expect(dialog.textContent).toContain(`${n} students are enrolled, so it needs at least ${n} seats`);
    fireEvent.change(seats, { target: { value: "12" } });
    expect(save().disabled).toBe(false);
    fireEvent.change(dialog.querySelectorAll("input[type=time]")[1], { target: { value: "15:00" } });
    expect(save().disabled).toBe(true);
    expect(dialog.textContent).toMatch(/It has to end after it starts/);
  });

  it("enrols and removes students from the class form, all in one save", () => {
    const s = portal(IN_TERM);
    const act = vi.fn(() => Promise.resolve({}));
    render(<Ctx.Provider value={store(s, act)}><MemoryRouter><ClassModal classId="class-mon" onClose={() => {}} /></MemoryRouter></Ctx.Provider>);
    const dialog = document.querySelector("[role=dialog]");
    const save = () => button(/^Save$/, "[role=dialog] button");
    const seats = [...dialog.querySelectorAll("label")].find((l) => l.textContent.startsWith("Seats")).querySelector("input");
    // Sky out, Uma in, and the seats down to two in the same save.
    fireEvent.change(dialog.querySelector("input[aria-label='Enrol a student']"), { target: { value: "uma" } });
    fireEvent.click(button(/^Uma Quill/, "[role=dialog] button"));
    expect(dialog.textContent).toContain("3 of 6 seats");
    const sky = [...dialog.querySelectorAll(".li")].find((row) => row.textContent.startsWith("SPSky Parker"));
    fireEvent.click([...sky.querySelectorAll("button")].find((b) => b.textContent === "Remove"));
    fireEvent.change(seats, { target: { value: "2" } });
    expect(save().disabled).toBe(true);
    expect(dialog.textContent).toContain("Choose why Sky is leaving.");
    fireEvent.click(button(/^Cost$/, "[role=dialog] button"));
    expect(save().disabled).toBe(false);
    fireEvent.change(seats, { target: { value: "1" } });
    expect(dialog.textContent).toContain("2 students will be enrolled, so it needs at least 2 seats");
    fireEvent.change(seats, { target: { value: "2" } });
    fireEvent.click(save());
    const [fn, msg] = act.mock.calls[0];
    expect(msg).toBe("Class saved. Uma enrolled. Sky removed");
    expect(typeof fn.remote).toBe("function");
    const after = fn(s).classes.find((c) => c.id === "class-mon");
    expect(after).toMatchObject({ cap: 2, enrolled: ["student-1", "student-3"] });
  });

  it("undoes a removal or an enrolment before saving", () => {
    const s = portal(IN_TERM);
    const act = vi.fn(() => Promise.resolve({}));
    render(<Ctx.Provider value={store(s, act)}><MemoryRouter><ClassModal classId="class-mon" onClose={() => {}} /></MemoryRouter></Ctx.Provider>);
    const dialog = document.querySelector("[role=dialog]");
    fireEvent.change(dialog.querySelector("input[aria-label='Enrol a student']"), { target: { value: "uma" } });
    fireEvent.click(button(/^Uma Quill/, "[role=dialog] button"));
    fireEvent.click(button(/^Undo$/, "[role=dialog] button"));
    fireEvent.click(button(/^Remove$/, "[role=dialog] button"));
    fireEvent.click(button(/^Keep$/, "[role=dialog] button"));
    fireEvent.click(button(/^Save$/, "[role=dialog] button"));
    expect(act.mock.calls[0][1]).toBe("Class saved");
    expect(act.mock.calls[0][0](s).classes.find((c) => c.id === "class-mon").enrolled).toEqual(["student-1", "student-2"]);
  });

  it("opens a student's own details from the class form", () => {
    const s = portal(IN_TERM);
    render(<Ctx.Provider value={store(s)}><MemoryRouter><ClassModal classId="class-mon" onClose={() => {}} /></MemoryRouter></Ctx.Provider>);
    fireEvent.click(button(/^Edit details$/, "[role=dialog] button"));
    expect([...document.querySelectorAll("[role=dialog]")].map((d) => d.getAttribute("aria-label"))).toContain("Edit Sam");
  });

  it("shows Edit class in the drawer, and enrols every week from the Every week tab", () => {
    const s = portal(IN_TERM);
    show(s, "/classes?c=class-mon");
    fireEvent.click(button(/^Edit class$/, "[role=dialog] button"));
    expect([...document.querySelectorAll("[role=dialog]")].some((d) => /^Edit /.test(d.getAttribute("aria-label")))).toBe(true);
    fireEvent.keyDown(document, { key: "Escape" });
    fireEvent.click(button(/^Every week/, "[role=dialog] button"));
    fireEvent.click(button(/^Enrol a student$/, "[role=dialog] button"));
    const add = [...document.querySelectorAll("[role=dialog]")].find((d) => d.getAttribute("aria-label") === "Add a student");
    expect(button(/^Every week$/, "[aria-label='Add a student'] button").getAttribute("aria-selected")).toBe("true");
    expect(add).toBeTruthy();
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

  it("corrects who came to a class already held, from Past weeks", () => {
    const s = portal(IN_TERM);
    const act = vi.fn(() => Promise.resolve({}));
    show(s, "/classes?c=class-mon", act);
    fireEvent.click(button(/^Past weeks$/, "[role=tab]"));
    expect(text()).not.toMatch(/classic portal/);
    const change = [...document.querySelectorAll("button")].filter((b) => b.textContent === "Change");
    expect(change).toHaveLength(3);
    fireEvent.click(change[2]);
    expect(text()).toMatch(/Week 1, 4 February/);
    const save = button(/^Save the roll$/, "[role=dialog] button");
    expect(save.disabled).toBe(true);
    fireEvent.click([...document.querySelectorAll("[role=dialog] .seg button")].filter((b) => b.textContent === "Here")[1]);
    fireEvent.click(save);
    expect(act.mock.calls[0][1]).toBe("Week 1 roll saved");
    expect(typeof act.mock.calls[0][0].remote).toBe("function");
  });

  it("reads an earlier term's rolls the first time that term is picked", () => {
    const more = { rolls: vi.fn(() => Promise.resolve(true)), activity: vi.fn() };
    const first = show(portal(IN_TERM), "/classes?c=class-mon", undefined, more);
    fireEvent.click(button(/^Past weeks$/, "[role=tab]"));
    expect(more.rolls).not.toHaveBeenCalled();
    fireEvent.change(document.querySelector("select[aria-label=Term]"), { target: { value: "2029_T4" } });
    expect(more.rolls).toHaveBeenCalledWith("class-mon", "2029_T4");
    expect(text()).toMatch(/Reading the rolls/);
    first.unmount();
    const held = shape({ ...rawData(), oldRolls: oldRolls(), me: { uid: "admin-1", name: "Avery" }, can: CAN }, IN_TERM);
    setCalendar(held, { name: "Avery" });
    more.rolls.mockClear();
    show(held, "/classes?c=class-mon", undefined, more);
    fireEvent.click(button(/^Past weeks$/, "[role=tab]"));
    fireEvent.change(document.querySelector("select[aria-label=Term]"), { target: { value: "2029_T4" } });
    expect(more.rolls).not.toHaveBeenCalled();
    expect(text()).toMatch(/Week 2.*1 more who has since left Tenacity/);
    expect(ODD.test(text())).toBe(false);
  });

  it("links a parent to a student who has none, and then shows the student under that family", () => {
    const s = portal(IN_TERM);
    const act = vi.fn(() => Promise.resolve({}));
    const first = show(s, "/families/unlinked-student-4", act);
    expect(text()).not.toMatch(/classic portal/);
    fireEvent.click(button(/^Link a parent$/));
    fireEvent.change(document.querySelector("[role=dialog] input"), { target: { value: "rae@" } });
    fireEvent.click(document.querySelector("[role=dialog] .pal-item"));
    fireEvent.click(button(/^Link to the Rowe family$/, "[role=dialog] button"));
    expect(act.mock.calls[0][1]).toBe("Vic linked to the Rowe family");
    expect(typeof act.mock.calls[0][0].remote).toBe("function");
    first.unmount();
    const raw = rawData();
    raw.students.find((x) => x.id === "student-4").parents = ["parent-3"];
    const after = shape({ ...raw, me: { uid: "admin-1", name: "Avery" }, can: CAN }, IN_TERM);
    setCalendar(after, { name: "Avery" });
    show(after, "/families/unlinked-student-4");
    expect(document.querySelector(".page h1").textContent).toBe("Rowe family");
    expect(text()).toMatch(/Vic Nobody/);
  });

  it("unlinks a student from a family only after asking", () => {
    const s = portal(IN_TERM);
    const act = vi.fn(() => Promise.resolve({}));
    const fam = Object.values(s.families).find((f) => f.email === "quinn@example.test");
    show(s, `/families/${fam.id}`, act);
    fireEvent.click(document.querySelector(".card-head [aria-label=More]"));
    fireEvent.click(button(/^Unlink from this family$/));
    expect(act).not.toHaveBeenCalled();
    expect(text()).toMatch(/Uma keeps their classes but comes off Quinn's account/);
    fireEvent.click(button(/^Unlink Uma$/, "[role=dialog] button"));
    expect(act.mock.calls[0][1]).toBe("Uma unlinked from the Quill family");
  });

  it("shows the whole activity log: older entries on request, and everything an entry recorded", () => {
    const more = { rolls: vi.fn(), activity: vi.fn(() => Promise.resolve()) };
    const first = show(portal(IN_TERM), "/settings?tab=activity", undefined, more);
    expect(text()).toMatch(/2 of the 2 entries read so far, back to 15 February 2030\. Search and filters cover only these\./);
    expect(text()).not.toMatch(/classic portal/);
    fireEvent.click(button(/^Show older entries$/));
    expect(more.activity).toHaveBeenCalledWith(1);
    first.unmount();
    const full = shape({ ...rawData(), auditOlder: olderAudit(), auditEnd: true, me: { uid: "admin-1", name: "Avery" }, can: CAN }, IN_TERM);
    setCalendar(full, { name: "Avery" });
    show(full, "/settings?tab=activity", undefined, more);
    expect(text()).toMatch(/3 of the 4 entries read so far, back to 3 February 2030\. That is the whole log\./);
    expect(button(/^Show older entries$/)).toBeFalsy();
    expect(text()).not.toMatch(/downloaded the owing report/);
    fireEvent.click(document.querySelector("input.check"));
    expect(text()).toMatch(/Avery downloaded the owing report as CSV\./);
    fireEvent.click(button(/corrected the week 1 roll/));
    expect(text()).toMatch(/Sky Parker: away/);
    expect(text()).toMatch(/attendance\.mark · audit-old-2/);
    fireEvent.change(document.querySelector("select[aria-label='Part of the business']"), { target: { value: "Money" } });
    expect(text()).toMatch(/1 of the 4 entries/);
    expect(ODD.test(text())).toBe(false);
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
