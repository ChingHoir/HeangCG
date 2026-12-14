import { describe, expect, it } from "vitest";
import { attemptPoints, initials, levelFor, pointsForLevel, starsFor } from "./game";

describe("attemptPoints (mirrors public.attempt_points)", () => {
  it("gives 10 points per correct answer", () => {
    expect(attemptPoints(10, 50).total).toBe(100);
    expect(attemptPoints(0, 50).total).toBe(0);
  });
  it("adds bonuses on quizzes of 10+ questions", () => {
    expect(attemptPoints(60, 60)).toMatchObject({ bonus: 100, total: 700 });
    expect(attemptPoints(45, 50)).toMatchObject({ bonus: 50, total: 500 });
    expect(attemptPoints(44, 50)).toMatchObject({ bonus: 0, total: 440 });
    expect(attemptPoints(5, 5)).toMatchObject({ bonus: 0, total: 50 });
  });
});

describe("levelFor", () => {
  it("follows the thresholds", () => {
    expect([1, 2, 3, 4, 5].map(pointsForLevel)).toEqual([0, 100, 300, 600, 1000]);
    expect(levelFor(0)).toMatchObject({ level: 1, title: "Rookie", floor: 0, next: 100, progress: 0 });
    expect(levelFor(99).level).toBe(1);
    expect(levelFor(100).level).toBe(2);
    expect(levelFor(450)).toMatchObject({ level: 3, title: "Explorer", progress: 0.5 });
    expect(levelFor(1000).level).toBe(5);
    expect(levelFor(13600).level).toBe(17);
    expect(levelFor(13600).title).toBe("Legend");
  });
  it("is consistent around every threshold", () => {
    for (let l = 1; l < 40; l++) {
      expect(levelFor(pointsForLevel(l)).level).toBe(l);
      if (l > 1) expect(levelFor(pointsForLevel(l) - 1).level).toBe(l - 1);
    }
  });
});

describe("starsFor / initials", () => {
  it("maps percentages to stars", () => {
    expect([0, 49, 50, 69, 70, 89, 90, 100].map(starsFor)).toEqual([0, 0, 1, 1, 2, 2, 3, 3]);
  });
  it("builds initials", () => {
    expect(initials("Alice Smith")).toBe("AS");
    expect(initials("bob")).toBe("BO");
    expect(initials("  ")).toBe("?");
  });
});
