import { describe, expect, it } from "vitest";
import { attendanceId, clockFor, daysBetween, longDate, relativeDay, shortDate, slotOf, sydney } from "./dates";

const terms = [
  { id: "2026_T4", termNum: 4, year: "2026", weeksNum: 8, startDateIso: "2026-10-11T13:00:00.000Z", endDateIso: "2026-12-04T13:00:00.000Z" },
  { id: "2027_T1", termNum: 1, year: "2027", weeksNum: 10, startDateIso: "2027-01-31T13:00:00.000Z", endDateIso: "2027-04-08T14:00:00.000Z" },
];

describe("dates", () => {
  it("reads the Sydney calendar day, not the UTC one", () => {
    // 9:30pm UTC on the 15th is 8:30am on the 16th in Sydney (daylight time).
    const p = sydney("2027-02-15T21:30:00.000Z");
    expect([p.y, p.m, p.d, p.key, p.hour]).toEqual([2027, 2, 16, "tue", 8]);
    expect(longDate("2027-02-15T21:30:00.000Z")).toBe("Tuesday 16 February");
  });

  it("names recent days and falls back to a short date", () => {
    const now = "2027-02-16T01:00:00.000Z";
    expect(relativeDay("2027-02-15T23:00:00.000Z", now)).toBe("Today");
    expect(relativeDay("2027-02-14T23:00:00.000Z", now)).toBe("Yesterday");
    expect(relativeDay("2027-02-11T01:00:00.000Z", now)).toBe("Thursday");
    expect(relativeDay("2027-01-20T01:00:00.000Z", now)).toBe("20 Jan");
    expect(shortDate("2026-11-20T01:00:00.000Z", now)).toBe("20 Nov 2026");
    expect(daysBetween("2027-02-01T01:00:00.000Z", now)).toBe(15);
  });

  it("turns a class start time into an hour and a label", () => {
    expect(slotOf("16:00")).toEqual({ hour: 16, time: "4:00pm" });
    expect(slotOf("17:30")).toEqual({ hour: 17.5, time: "5:30pm" });
  });

  it("finds the term, the week and the days on screen mid-term", () => {
    const c = clockFor("2027-02-16T01:00:00.000Z", terms); // Tuesday of week 3
    expect(c.inTerm).toBe(true);
    expect(c.term.id).toBe("2027_T1");
    expect(c.week).toBe(3);
    expect(c.todayKey).toBe("tue");
    expect(c.tomorrowKey).toBe("wed");
    expect(c.days.map((d) => `${d.k}${d.date}`)).toEqual(["mon15", "tue16", "wed17", "thu18"]);
    expect(c.days.map((d) => d.past)).toEqual([true, false, false, false]);
    expect(attendanceId(c.weekTerm, c.week)).toBe("2027_T1_W3");
  });

  it("shows next week once this week's last class has run", () => {
    const c = clockFor("2027-02-19T01:00:00.000Z", terms); // Friday of week 3
    expect(c.viewingNextWeek).toBe(true);
    expect(c.week).toBe(4);
    expect(c.todayKey).toBe(null);
    expect(c.tomorrowKey).toBe("mon");
    expect(c.days[0].date).toBe(22);
  });

  it("points at the next term in the holidays", () => {
    const c = clockFor("2026-12-20T01:00:00.000Z", terms);
    expect(c.inTerm).toBe(false);
    expect(c.term.id).toBe("2027_T1");
    expect(c.weekTerm).toBe(null);
    expect(c.week).toBe(null);
  });

  it("is on the last day of term on the day it ends", () => {
    const c = clockFor("2026-12-03T05:00:00.000Z", terms); // Thursday 3 December, week 8
    expect(c.inTerm).toBe(true);
    expect(c.week).toBe(8);
    expect(c.nextTerm.id).toBe("2027_T1");
  });
});
