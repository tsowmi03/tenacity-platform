// What an admin is told when a class had a place but a week was already full
// (AWP-28): which weeks, and when the student actually starts.
import { describe, expect, it } from "vitest";
import { fullWeekLines } from "./fullWeeks";

const name = (id) => ({ wed: "Wednesday 5pm", thu: "Thursday 4pm" })[id];
// 5pm Sydney on Wednesday 2, 9 and 16 December 2026.
const W1 = "2026-12-02T06:00:00.000Z", W2 = "2026-12-09T06:00:00.000Z", W3 = "2026-12-16T06:00:00.000Z";

describe("fullWeekLines", () => {
  it("says nothing when no week was full", () => {
    expect(fullWeekLines({ student: "Mia", skipped: [], first: [{ classId: "wed", sessionId: "a", date: W1 }] }, name)).toEqual([]);
    expect(fullWeekLines({ student: "Mia" }, name)).toEqual([]);
  });

  it("names the full week and the first lesson", () => {
    expect(fullWeekLines({ student: "Mia", skipped: [{ classId: "wed", sessionId: "a", date: W1 }], first: [{ classId: "wed", sessionId: "b", date: W2 }] }, name))
      .toEqual(["Wednesday 5pm was already full on Wed 2 Dec, so Mia is not on that roll. First lesson: Wed 9 Dec."]);
  });

  it("lists several full weeks in order", () => {
    const skipped = [{ classId: "wed", sessionId: "a", date: W1 }, { classId: "wed", sessionId: "b", date: W2 }];
    expect(fullWeekLines({ student: "Mia", skipped, first: [{ classId: "wed", sessionId: "c", date: W3 }] }, name))
      .toEqual(["Wednesday 5pm was already full on Wed 2 Dec and Wed 9 Dec, so Mia is not on those rolls. First lesson: Wed 16 Dec."]);
  });

  it("says so when every week left is full", () => {
    expect(fullWeekLines({ student: "Mia", skipped: [{ classId: "wed", sessionId: "a", date: W1 }], first: [{ classId: "wed", sessionId: null, date: null }] }, name))
      .toEqual(["Wednesday 5pm is already full on Wed 2 Dec, so Mia is on no roll yet. Tell the family before they come."]);
  });

  it("writes one sentence per class, and only for a class with a full week", () => {
    const lines = fullWeekLines({
      student: "Mia",
      skipped: [{ classId: "thu", sessionId: "a", date: "2026-12-03T05:00:00.000Z" }],
      first: [{ classId: "wed", sessionId: "a", date: W1 }, { classId: "thu", sessionId: "b", date: "2026-12-10T05:00:00.000Z" }],
    }, name);
    expect(lines).toEqual(["Thursday 4pm was already full on Thu 3 Dec, so Mia is not on that roll. First lesson: Thu 10 Dec."]);
  });

  it("still makes sense without a date or a class name", () => {
    expect(fullWeekLines({ skipped: [{ classId: "gone", sessionId: "a", date: null }], first: [] }, () => ""))
      .toEqual(["The class is already full in one week, so the student is on no roll yet. Tell the family before they come."]);
  });
});
