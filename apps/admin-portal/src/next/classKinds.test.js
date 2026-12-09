import { describe, expect, it } from "vitest";
import { clockText, coursesOf, coursesText, defaultHours, lengthText, primaryType, seniorPrice, toClock, toHours } from "./classKinds.js";

describe("what a class covers", () => {
  it("reads a shared class's list, and a single course from its type", () => {
    expect(coursesOf({ type: "advmath11", courses: ["stdmath11", "ADVMATH11"] })).toEqual(["stdmath11", "advmath11"]);
    expect(coursesOf({ type: "ex1eng12" })).toEqual(["ex1eng12"]);
    expect(coursesOf({ type: "5-10" })).toEqual([]);
  });

  it("ignores a list that no longer includes the type, as the app does", () => {
    expect(coursesOf({ type: "ex1math11", courses: ["stdmath11", "advmath11"] })).toEqual(["ex1math11"]);
    expect(coursesOf({ type: "5-10", courses: ["stdmath11"] })).toEqual([]);
  });

  it("names the courses the way an admin says them", () => {
    expect(coursesText(["stdmath11", "advmath11"])).toBe("Year 11 Maths Standard and Advanced");
    expect(coursesText(["advmath11", "adveng11"])).toBe("Year 11 Maths Advanced and Year 11 English Advanced");
  });

  it("keeps Advanced in the type when a class covers it", () => {
    expect(primaryType(["stdmath11", "advmath11"])).toBe("advmath11");
    expect(primaryType(["ex1eng11"])).toBe("ex1eng11");
    expect(primaryType([])).toBe("5-10");
  });

  it("starts senior groups at two hours and $130, or 1½ hours and $100 for Extension alone", () => {
    expect([defaultHours([]), defaultHours(["stdmath11", "advmath11"]), defaultHours(["ex1math11"])]).toEqual([1, 2, 1.5]);
    expect([seniorPrice([]), seniorPrice(["advmath11", "ex1math11"]), seniorPrice(["ex1math11", "ex2math12"])]).toEqual([null, 130, 100]);
  });
});

describe("clock times", () => {
  it("turns times into hours and back, within the day", () => {
    expect(toHours("16:30")).toBe(16.5);
    expect(toHours("25:00")).toBeNull();
    expect(toClock(19.25)).toBe("19:15");
    expect(toClock(25)).toBe("23:59");
    expect(clockText("09:05")).toBe("9:05am");
    expect(clockText("21:00")).toBe("9:00pm");
  });

  it("says how long a class runs", () => {
    expect([1, 1.5, 2, 1.25, 0.75].map(lengthText)).toEqual(["1 hour", "1½ hours", "2 hours", "1 hour 15 min", "45 min"]);
  });
});

describe("a Year 11 student's courses", () => {
  it("names a course as a student's subject, and offers a year's courses", async () => {
    const { subjectText, subjectsFor, takesSubject } = await import("./store.jsx");
    expect(subjectText(["advmath11", "stdeng11"])).toBe("Maths Advanced and English Standard");
    expect(subjectText(["Maths", "English"])).toBe("Maths and English");
    expect(subjectText([])).toBe("No subject set");
    expect(subjectsFor(8)).toEqual(["Maths", "English"]);
    expect(subjectsFor("11")).toEqual(["stdmath11", "advmath11", "ex1math11", "stdeng11", "adveng11", "ex1eng11"]);
    expect(takesSubject(["advmath11"], "Maths")).toBe(true);
    expect(takesSubject(["advmath11"], "English")).toBe(false);
    expect(takesSubject(["maths"], "Maths")).toBe(true);
  });
});
