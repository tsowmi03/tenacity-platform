// Made-up families, classes and figures for the design preview (next.html).
// Nothing here talks to Firebase, and none of it ships in the real portal.
import { useCallback, useMemo, useRef, useState } from "react";
import { Ctx, DAYS, HOURS, termLines } from "./store";

// In the preview every panel is switched on.
const ALL = new Proxy({}, { get: () => true });
const MAIL_CLOSE = { eyebrow: "Stay connected", title: "Everything else, all in one place", body: "Open the Tenacity app for timetables, invoices and messages.", label: "", url: "" };
const lineSum = (lines) => lines.reduce((n, l) => n + l.qty * l.unit, 0);
// `days` is the days a tutor has said they can work.
const STAFF = {
  tom: { id: "tom", name: "Tom", role: "Head Tutor", rate: 70, admin: true, phone: "0400 000 001", email: "tom@example.com", days: ["mon", "tue", "wed", "thu"] },
  josh: { id: "josh", name: "Josh", role: "Head Tutor", rate: 70, admin: true, phone: "0400 000 002", email: "josh@example.com", days: ["tue", "wed", "thu"] },
  maria: { id: "maria", name: "Maria", role: "Head Tutor", rate: 70, phone: "0400 000 003", email: "maria@example.com", days: ["tue", "thu"] },
  peter: { id: "peter", name: "Peter", role: "Tutor", rate: 50, phone: "0400 000 004", email: "peter@example.com", days: ["mon", "tue", "wed"] },
  carlos: { id: "carlos", name: "Carlos", role: "Tutor", rate: 50, phone: "0400 000 005", email: "carlos@example.com", days: ["tue", "thu"] },
  parthena: { id: "parthena", name: "Parthena", role: "Tutor", rate: 50, phone: "0400 000 006", email: "parthena@example.com", days: ["mon", "wed"] },
};
const DAY_TUTORS = {
  mon: { 4: ["tom", "parthena"], 5: ["tom", "parthena"], 6: ["tom"], 7: ["tom", "parthena"] },
  tue: { 4: ["maria", "peter"], 5: ["maria", "peter"], 6: ["josh", "carlos"], 7: ["josh", "carlos"] },
  wed: { 4: ["josh", "parthena"], 5: ["josh", "parthena"], 6: ["josh", "parthena"], 7: ["josh", "parthena"] },
  thu: { 4: ["josh", "carlos"], 5: ["josh", "carlos"], 6: ["josh", "carlos"], 7: ["josh", "carlos"] },
};

// surname | parent | child:year:classes:subjects (M, E or ME) ; ...
const FAMILIES = `Haddad|Mona|Mina:9:tue-4:M;Sara:7:tue-5:E
Tran|Kim|Marcus:10:tue-6:M
Nguyen|Linh|Chloe:8:wed-5:E
Boutros|Nadia|Lucas:8:tue-5,thu-6:ME
Georgiou|Eleni|Elena:8:tue-6,wed-7:ME
Khoury|Rita|Amy:9:tue-6:M;Noah:7:tue-7:M
Salib|Mary|Jacob:9:thu-5:E
Mikhail|George|Daniel:8:tue-4:M;Ava:7:tue-7:E
Sarkis|Joseph|Jonah:9:tue-4:ME
Tadros|Sandra|Leo:10:tue-7,mon-4:ME
Awad|Hany|Karim:10:mon-4,mon-5:ME
Ibrahim|Mariam|Youssef:9:mon-4:M;Mira:6:mon-7:E
Gerges|Amal|Bishoy:8:mon-4,mon-7:M
Wahba|Nancy|Tia:7:mon-5:E;Zac:5:mon-6:M
Hanna|Mark|Verena:9:mon-5,mon-6:ME
Saad|Dina|Andrew:10:mon-7:M
Lee|Grace|Ethan:8:mon-7:E
Patel|Anita|Riya:9:wed-4,wed-5:ME
Morcos|Fady|Tony:10:wed-4:M;Clara:8:wed-5:E
Chen|Wei|Jason:7:wed-4,wed-7:ME
Basta|Irene|Kyrillos:10:wed-6,wed-7:M
Yacoub|Samir|Joy:8:wed-6:E;Abanoub:6:wed-5:M
Kaldas|Hoda|Pierre:9:wed-6:M
Singh|Raj|Arjun:10:wed-6:ME
Mousa|Laila|Hana:7:wed-7:E
Abdelmalek|Sherif|Mena:9:thu-4,thu-5:ME
Rizk|Vivian|Carol:8:thu-4:E;Paul:10:thu-6:M
Zaki|Emad|Tim:7:thu-4,thu-7:ME
Brown|Sarah|Oliver:8:thu-4:M
Nassif|Jenny|Maya:9:thu-5,thu-7:ME
Fahmy|Ramy|David:6:thu-5:M
Shenouda|Marian|Kevin:10:thu-6,thu-7:M
Aziz|Tamer|Nour:9:thu-6:E
Dawoud|Heba|Sam:8:thu-7:M`;

const NOTE_M = ["Solid on linear equations. Start simultaneous equations next week.", "Worked through the practice paper. Careless errors with negatives.", "Confident with fractions now. Moving on to ratios.", "Needs more practice on worded problems. Homework set."];
const NOTE_E = ["Paragraph structure is improving. Needs to quote from the text.", "Good discussion of the novel. Essay plan due next lesson.", "Reading aloud with more confidence. Comprehension task set."];
const SINCE = ["Term 2 2025", "Term 1 2026", "Term 3 2025", "Term 4 2026", "Term 1 2025", "Term 3 2026"];
const PAID_ON = ["2 Feb", "3 Feb", "5 Feb", "8 Feb", "9 Feb", "11 Feb"];
const SUBURBS = ["Narwee", "Riverwood", "Beverly Hills", "Narwee", "Peakhurst", "Kingsgrove", "Narwee", "Roselands"];
const SCHOOLS = ["St Mark's College", "Kingsgrove High", "Narwee High", "Beverly Hills High", "St Mark's College", "Kingsgrove North High", "Narwee High"];
// How long since each family opened the parent app, in days. null means never.
const QUIET = { boutros: 24, fahmy: null, mousa: 19 };

function build() {
  const classes = DAYS.flatMap((d) => HOURS.map((h) => ({ id: `${d.k}-${h.k}`, day: d.k, hour: h.k, time: h.time, cap: 4, name: "", tutors: DAY_TUTORS[d.k][h.k], enrolled: [] })));
  const byId = Object.fromEntries(classes.map((c) => [c.id, c]));
  const families = {};
  const students = {};
  const invoices = [];
  FAMILIES.split("\n").forEach((line, i) => {
    const [surname, parent, kids] = line.split("|");
    const fid = surname.toLowerCase();
    families[fid] = {
      id: fid, name: surname, parent: `${parent} ${surname}`, phone: `0400 000 ${String(101 + i * 7).padStart(3, "0")}`,
      email: `${parent.toLowerCase()}.${fid}@example.com`, parent2: null, since: SINCE[i % SINCE.length], tokens: i % 5 === 0 ? 2 : i % 3 === 0 ? 1 : 0,
      referredBy: fid === "haddad" ? "boutros" : null, notes: [], studentIds: [],
      suburb: SUBURBS[i % SUBURBS.length], opened: fid in QUIET ? QUIET[fid] : i % 6, unread: fid in QUIET ? (fid === "fahmy" ? 3 : 2) : 0, checked: false,
    };
    kids.split(";").forEach((kid, k) => {
      const [first, year, cls, subj] = kid.split(":");
      const sid = `${fid}-${first.toLowerCase()}`;
      const subjects = [subj.includes("M") && "Maths", subj.includes("E") && "English"].filter(Boolean);
      const att = Array.from({ length: 8 }, (_, w) => ((i * 3 + k * 5 + w * 7) % 11 === 0 ? 0 : 1));
      const notes = subjects[0] === "Maths" ? NOTE_M : NOTE_E;
      // fbDays: days since a tutor last wrote feedback for this student.
      students[sid] = { id: sid, familyId: fid, first, last: surname, year: Number(year), subjects, att, feedback: notes[(i + k) % notes.length], fbDays: (i * 5 + k * 3) % 13 === 4 ? 15 + (i % 4) : ((i + k) % 7) + 1, fbNudged: false, school: Number(year) <= 6 ? (i % 2 ? "Narwee Public" : "Riverwood Public") : SCHOOLS[(i + k) % SCHOOLS.length] };
      families[fid].studentIds.push(sid);
      cls.split(",").forEach((cid) => byId[cid].enrolled.push(sid));
    });
  });
  families.haddad.notes = [{ by: "Tom", when: "3 Feb", text: "Call after 6pm, Mona works shifts. Sara is shy for the first ten minutes, then fine." }];
  students["mousa-hana"].att = [1, 1, 1, 1, 0, 1, 0, 1];
  families.khoury.parent2 = { name: "Elias Khoury", phone: "0400 000 512", email: "elias.khoury@example.com" };
  const state = { families, students, classes };
  Object.values(families).forEach((f, i) => {
    const base = { familyId: f.id, xero: "synced", note: "", reminders: 0 };
    if (f.since !== "Term 1 2026" || i % 2) {
      const lines = termLines(state, f.id, 8);
      invoices.push({ ...base, id: `i${150 + i}`, no: 150 + i, term: "Term 4 2026", lines, amount: lineSum(lines), status: "paid", paidOn: "9 Oct", method: "card" });
    }
    const lines = termLines(state, f.id, 10);
    const owing = {
      // pay: what the family did with the invoice in the app.
      boutros: { status: "overdue", days: 19, due: "28 Jan", reminders: 4, lastReminder: "11 Feb", pay: { seen: false } },
      georgiou: { status: "overdue", days: 6, due: "10 Feb", reminders: 2, lastReminder: "10 Feb", xero: "none", pay: { seen: true, started: 3, failed: 2, last: "Sunday 8:14pm" } },
      nguyen: { status: "unpaid", due: "Friday 19 Feb", reminders: 1, lastReminder: "12 Feb", xero: "none", pay: { seen: true, started: 1, failed: 0, last: "Friday 7:02pm" } },
    }[f.id];
    invoices.push({ ...base, id: `i${201 + i}`, no: 201 + i, term: "Term 1 2027", lines, amount: lineSum(lines), ...(owing || { status: "paid", method: i % 4 ? "card" : "bank transfer", paidOn: f.id === "haddad" ? "15 Feb" : PAID_ON[i % PAID_ON.length] }) });
  });
  invoices.push({ id: "i290", no: 290, familyId: "tran", term: "Draft", xero: "none", note: "Waiting to hear if Marcus adds a second hour.", reminders: 0, lines: [{ desc: "Marcus: two extra lessons", qty: 2, unit: 70 }], amount: 140, status: "draft" });
  return {
    ...state,
    staff: STAFF,
    invoices,
    week: { "tue-6": { away: ["tran-marcus"] }, "tue-4": { oneOff: ["nguyen-chloe"] } },
    waitlist: [
      { id: "w1", studentId: "salib-jacob", classId: "wed-4", from: "thu-5", status: "active", added: "8 Feb", reason: "Thursday clashes with soccer training" },
      { id: "w2", studentId: "lee-ethan", classId: "tue-7", from: "mon-7", status: "accepted", added: "20 Jan", reason: "Wanted Tuesdays" },
    ],
    dismissed: [],
    // Time off a tutor has asked for. `to` is who covers, once someone does.
    leave: [
      { id: "lv1", staff: "parthena", day: "wed", note: "Uni exam", asked: "Sunday", to: null },
      { id: "lv2", staff: "peter", day: "tue", date: "Tuesday 9 Feb", note: "Sick", asked: "9 Feb", to: "carlos", past: true },
    ],
    // Students who left, with the reason picked when they were removed.
    left: [
      { id: "x1", student: "Year 10 student", when: "Term 4 2026", reason: "Finished Year 10" },
      { id: "x2", student: "Year 10 student", when: "Term 4 2026", reason: "Finished Year 10" },
      { id: "x3", student: "Year 8 student", when: "Term 4 2026", reason: "Timetable clash" },
      { id: "x4", student: "Year 6 student", when: "Term 3 2026", reason: "Moved away" },
      { id: "x5", student: "Year 9 student", when: "Term 3 2026", reason: "Cost" },
      { id: "x6", student: "Year 7 student", when: "Term 3 2026", reason: "Timetable clash" },
    ],
    run: { sent: false, skip: [], termId: "sample", due: null, count: 0, total: 0 },
    weekPaid: false,
    queue: [
      { id: "q1", kind: "lead", status: "new", emailFailed: true, family: "Farah", carer: "Rami Farah", phone: "0400 000 811", email: "rami.farah@example.com", student: "Year 8 student", year: 8, asked: ["Maths"], days: "Any day after 5pm", can: { days: ["mon", "tue", "wed", "thu"], from: 5 }, journey: { source: "Google search", device: "Phone", visits: 2, steps: ["Home page", "Subjects", "Enquiry form"], time: "4 minutes" }, when: "Yesterday 6:40pm", message: "Looking for Maths help for my son in Year 8. Any day after 5pm works.", notes: [], wants: [] },
      { id: "q2", kind: "enrolment", status: "called", family: "Mansour", carer: "Rania Mansour", phone: "0400 000 822", email: "rania.mansour@example.com", student: "Adam", year: 7, subjects: ["Maths", "English"], school: "St Mark's College", dob: "3 May 2014", leave: true, allergies: "", emergency: "Sam Mansour (father), 0400 000 833", heard: "A friend or family member", journey: { source: "The Haddad family's referral link", device: "Phone", visits: 1, steps: ["Home page", "Registration form, all 7 steps"], time: "9 minutes" }, info: "Wants help with fractions and essay structure.", when: "Sunday", referredBy: "haddad", discount: true, notes: [{ by: "Tom", when: "Monday 4:15pm", text: "Happy to start next week. Prefers Tuesday." }], wants: [{ classId: "tue-5" }, { classId: "thu-4" }] },
      { id: "q3", kind: "enrolment", status: "new", family: "Vo", carer: "Thanh Vo", phone: "0400 000 844", email: "thanh.vo@example.com", student: "Lily", year: 10, subjects: ["Maths"], school: "Kingsgrove High", dob: "19 August 2011", leave: false, allergies: "Peanuts", emergency: "Minh Vo (mother), 0400 000 855", heard: "Google", journey: { source: "Google search", device: "Computer", visits: 3, steps: ["Home page", "Tutoring in Kingsgrove", "Reviews", "Registration form, all 7 steps"], time: "6 minutes" }, info: "Preparing for Year 10 exams.", when: "Monday", notes: [], wants: [{ classId: "mon-6" }] },
      { id: "q4", kind: "lead", status: "trial", family: "Papas", carer: "Elena Papas", phone: "0400 000 866", email: "elena.papas@example.com", student: "Year 9 student", year: 9, asked: ["English"], days: "Mondays or Tuesdays after 6pm", can: { days: ["mon", "tue"], from: 6 }, journey: { source: "Instagram", device: "Phone", visits: 1, steps: ["Home page", "Registration form: year, subject"], stuck: "Class time. Pressed Next 4 times with no time picked, then chose \"None of these times suit\".", time: "7 minutes" }, when: "Last Thursday", message: "None of the listed times suit. Tuesdays or Mondays after 6pm would work.", trial: "Tuesday 23 Feb, 7:00pm", notes: [{ by: "Josh", when: "Friday 11:00am", text: "Booked a free trial for next Tuesday." }], wants: [] },
      { id: "q5", kind: "lead", status: "enrolled", family: "Haddad", carer: "Mona Haddad", phone: "0400 000 101", email: "mona.haddad@example.com", student: "Two children", year: 9, asked: ["Maths", "English"], days: "Tuesdays", when: "20 Jan", message: "A friend recommended you. Two children, Years 7 and 9.", notes: [], wants: [] },
      { id: "q6", kind: "lead", status: "closed", family: "Ng", carer: "Peter Ng", phone: "0400 000 877", email: "peter.ng@example.com", student: "Year 12 student", year: 12, asked: ["Maths"], days: "Weekends", when: "14 Jan", message: "Do you take Year 12 on Saturdays?", notes: [{ by: "Tom", when: "15 Jan", text: "We don't run weekends or Year 12. Told them." }], closeReason: "A year or subject we don't offer", wants: [] },
      { id: "q7", kind: "enrolment", status: "archived", family: "Costa", carer: "Maria Costa", phone: "0400 000 888", email: "maria.costa@example.com", student: "Luca", year: 6, subjects: ["English"], school: "Narwee Public", dob: "2 March 2015", leave: false, allergies: "", emergency: "Tony Costa (father), 0400 000 899", heard: "Church community", info: "", when: "November 2026", notes: [{ by: "Josh", when: "November", text: "Handled last term. Chose not to start." }], closeReason: "Times don't suit", wants: [{ classId: "mon-6" }] },
    ],
    referrals: [
      { id: "r1", family: "Haddad", familyId: "haddad", by: "boutros", status: "successful", reward: "owed", when: "2 Feb" },
      { id: "r2", family: "Mansour", familyId: null, by: "haddad", status: "pending", reward: "", when: "Sunday" },
      { id: "r3", family: "Lee", familyId: "lee", by: "saad", status: "successful", reward: "applied", when: "Term 3 2026" },
    ],
    y11: [
      { id: "y1", student: "Marc D.", parent: "Sonia Daher", phone: "0400 000 901", email: "sonia.daher@example.com", courses: ["Mathematics Advanced"], school: "St Mark's College", days: "Mon, Wed", note: "", ours: true, when: "2 Feb", archived: false },
      { id: "y2", student: "Jess T.", parent: "Huong Tran", phone: "0400 000 902", email: "huong.tran@example.com", courses: ["Mathematics Advanced", "English Advanced"], school: "Kingsgrove High", days: "Tue", note: "Would prefer a 6pm start.", ours: false, when: "3 Feb", archived: false },
      { id: "y3", student: "George S.", parent: "Mary Salib", phone: "0400 000 143", email: "mary.salib@example.com", courses: ["Mathematics Advanced"], school: "St Mark's College", days: "Thu", note: "", ours: true, when: "5 Feb", archived: false },
      { id: "y4", student: "Ana P.", parent: "Lena Petrou", phone: "0400 000 904", email: "lena.petrou@example.com", courses: ["Mathematics Advanced", "Mathematics Extension 1"], school: "Beverly Hills Girls", days: "Mon, Thu", note: "", ours: false, when: "8 Feb", archived: false },
      { id: "y5", student: "Sam K.", parent: "Rita Khoury", phone: "0400 000 136", email: "rita.khoury@example.com", courses: ["English Advanced"], school: "St Mark's College", days: "Wed", note: "Older brother of Amy and Noah.", ours: true, when: "9 Feb", archived: false },
      { id: "y6", student: "Dylan W.", parent: "Kate Walsh", phone: "0400 000 906", email: "kate.walsh@example.com", courses: ["English Standard"], school: "Narwee High", days: "Any", note: "", ours: false, when: "11 Feb", archived: false },
      { id: "y7", student: "Test entry", parent: "Test", phone: "", email: "test@example.com", courses: ["Mathematics Standard"], school: "", days: "", note: "", ours: false, when: "30 Jan", archived: true },
    ],
    announcements: [
      { id: "a1", title: "Parent-teacher evening", body: "Bookings for the parent-teacher evening open next Monday.", audience: "Parents", via: "App and email", when: "8 Feb", opened: 26, archived: false },
      { id: "a2", title: "Term 1 has started", body: "Welcome back. Classes run as normal from this week.", audience: "Everyone", via: "App", when: "1 Feb", opened: 37, archived: false },
      { id: "a3", title: "Holiday homework", body: "Please bring holiday homework to the first lesson of term.", audience: "Parents", via: "App", when: "18 Jan", opened: 31, archived: true },
    ],
    emails: [
      { id: "e1", status: "draft", subject: "Parent-teacher evening, plus a parking change", preheader: "Bookings open Monday", masthead: { eyebrow: "Weekly family update", title: "" }, cta: MAIL_CLOSE, edited: "Today 8:05am", blocks: [{ id: "b1", type: "text", tone: "plain", eyebrow: "", title: "", body: "Hi everyone, two quick things this week." }, { id: "b2", type: "announcement", announcementId: "a1", eyebrow: "" }, { id: "b3", type: "button", label: "Open the app", url: "https://example.com/app", align: "left" }, { id: "b4", type: "signature", name: "Tom and Josh", role: "", body: "Thanks," }] },
      { id: "e2", status: "sent", subject: "Welcome back to Term 1", preheader: "Classes run as normal from this week", masthead: { eyebrow: "Weekly family update", title: "" }, cta: MAIL_CLOSE, edited: "1 Feb", when: "1 Feb, 5:30pm", recipients: 34, delivered: 34, blocks: [{ id: "b1", type: "announcement", announcementId: "a2", eyebrow: "" }, { id: "b2", type: "signature", name: "Tom and Josh", role: "", body: "Thanks," }] },
    ],
    survey: [
      { id: "s1", parent: "Mona Haddad", familyId: "haddad", year: "7 to 10", subject: "Maths", nps: 10, sat: 5, app: 4, use: "Weekly", agree: [1, 1, 1, 1], said: "Mina actually looks forward to Tuesdays now.", contact: false, when: "9 Feb" },
      { id: "s2", parent: "Kim Tran", familyId: "tran", year: "7 to 10", subject: "Maths", nps: 9, sat: 5, app: 5, use: "Weekly", agree: [1, 1, 1, 1], said: "The feedback after each lesson is really useful.", contact: false, when: "9 Feb" },
      { id: "s3", parent: "Nadia Boutros", familyId: "boutros", year: "7 to 10", subject: "English", nps: 6, sat: 3, app: 2, use: "Rarely", agree: [1, 0, 1, 0], said: "I'd like to know earlier when a tutor changes.", contact: true, replied: false, when: "10 Feb" },
      { id: "s4", parent: "Nancy Wahba", familyId: "wahba", year: "5 to 6", subject: "Maths", nps: 10, sat: 5, app: 4, use: "A few times a term", agree: [1, 1, 1, 1], said: "Zac's confidence with fractions has changed completely.", contact: false, when: "10 Feb" },
      { id: "s5", parent: "Wei Chen", familyId: "chen", year: "7 to 10", subject: "English", nps: 8, sat: 4, app: 4, use: "Weekly", agree: [1, 1, 1, null], said: "", contact: false, when: "11 Feb" },
      { id: "s6", parent: "Ramy Fahmy", familyId: "fahmy", year: "5 to 6", subject: "Maths", nps: 9, sat: 4, app: 3, use: "Never", agree: [1, 1, 0, 1], said: "I didn't know the app showed invoices.", contact: true, replied: false, when: "12 Feb" },
      { id: "s7", parent: "Anita Patel", familyId: "patel", year: "7 to 10", subject: "Maths", nps: 10, sat: 5, app: 5, use: "Weekly", agree: [1, 1, 1, 1], said: "Small classes make all the difference.", contact: false, when: "12 Feb" },
      { id: "s8", parent: "Sarah Brown", familyId: "brown", year: "7 to 10", subject: "Maths", nps: 7, sat: 4, app: 4, use: "A few times a term", agree: [1, 1, null, 1], said: "", contact: false, when: "13 Feb" },
    ],
    terms: [
      { id: "t26-4", year: 2026, n: 4, start: "12 October", end: "4 December", weeks: 8, status: "Completed", rolls: true },
      { id: "t27-1", year: 2027, n: 1, start: "1 February", end: "9 April", weeks: 10, status: "Active", rolls: true },
      { id: "t27-2", year: 2027, n: 2, start: "26 April", end: "2 July", weeks: 10, status: "Upcoming", rolls: false },
      { id: "t27-3", year: 2027, n: 3, start: "19 July", end: "24 September", weeks: 10, status: "Upcoming", rolls: false },
      { id: "t27-4", year: 2027, n: 4, start: "11 October", end: "3 December", weeks: 8, status: "Upcoming", rolls: false },
    ],
    activity: [
      { id: "s1", when: "8:12am", who: "Kim Tran", text: "Tran family reported Marcus away today (6:00pm). Token given.", familyId: "tran", before: "Tokens: 1", after: "Tokens: 2" },
      { id: "s2", when: "7:55am", who: "Linh Nguyen", text: "Nguyen family booked a one-off for Chloe today at 4:00pm with a token.", familyId: "nguyen", before: "Tokens: 1", after: "Tokens: 0" },
      { id: "s3", when: "Mon", who: "Mona Haddad", text: "Haddad family paid invoice 201 by card.", familyId: "haddad", before: "Unpaid", after: "Paid" },
      { id: "s4", when: "Mon", who: "Josh", text: "Jacob Salib joined the waitlist for Wednesday 4:00pm.", familyId: "salib" },
      { id: "s5", when: "Mon", who: "Rita Khoury", text: "Khoury family swapped Noah to Tuesday 7:00pm from this week.", familyId: "khoury", before: "Monday 5:00pm", after: "Tuesday 7:00pm" },
      { id: "s6", when: "2 Feb", who: "Tom", text: "Accepted the Haddad enrolment. App account created.", familyId: "haddad" },
    ],
  };
}



export function SampleStoreProvider({ children }) {
  const [state, setState] = useState(build);
  const [toasts, setToasts] = useState([]);
  const ref = useRef(state);
  ref.current = state;
  const seq = useRef(0);

  const toast = useCallback((msg, undo) => {
    const id = ++seq.current;
    // One message at a time. Undo restores the whole state, so only the newest change offers it.
    setToasts([{ id, msg, undo }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 8000);
  }, []);
  // Run an action. Every change can be undone from its toast.
  const act = useCallback((fn, msg) => {
    const prev = ref.current;
    setState(fn(prev));
    if (msg) toast(msg, () => setState(prev));
  }, [toast]);
  const reset = useCallback(() => { setState(build()); toast("Sample data reset"); }, [toast]);
  const closeToast = useCallback((id) => setToasts((t) => t.filter((x) => x.id !== id)), []);

  const value = useMemo(() => ({ s: { ...state, can: ALL }, act, toast, reset, toasts, closeToast, busy: 0, sample: true }), [state, act, toast, reset, toasts, closeToast]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
