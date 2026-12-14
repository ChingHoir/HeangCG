import { describe, expect, it } from "vitest";
import { lengthOptions, parseChoices, percent } from "./quiz";
import { safeNext } from "./safe-redirect";
import { fingerprint, importPayloadSchema, questionSchema } from "./validation";

describe("lengthOptions", () => {
  it("offers 50, 100 and all when there are many questions", () => {
    expect(lengthOptions(840).map((o) => o.value)).toEqual(["50", "100", "all"]);
  });
  it("only offers lengths shorter than the lesson", () => {
    expect(lengthOptions(78).map((o) => o.value)).toEqual(["50", "all"]);
    expect(lengthOptions(40).map((o) => o.value)).toEqual(["all"]);
    expect(lengthOptions(100).map((o) => o.value)).toEqual(["50", "all"]);
  });
});

describe("helpers", () => {
  it("parses choices defensively", () => {
    expect(parseChoices([{ key: "A", text: "x" }, null, { text: "no key" }])).toEqual([{ key: "A", text: "x" }]);
    expect(parseChoices("nope")).toEqual([]);
  });
  it("computes percentages", () => {
    expect(percent(37, 50)).toBe(74);
    expect(percent(0, 0)).toBe(0);
  });
  it("only allows local redirects", () => {
    expect(safeNext("/quiz/1")).toBe("/quiz/1");
    expect(safeNext("//evil.test")).toBe("/dashboard");
    expect(safeNext("https://evil.test")).toBe("/dashboard");
    expect(safeNext("/\\evil.test")).toBe("/dashboard");
  });
});

describe("questionSchema", () => {
  const base = {
    lessonId: "10000000-0000-4000-8000-000000000001",
    prompt: " What? ",
    explanation: "",
    isActive: true,
  };

  it("drops empty choices and re-keys the rest", () => {
    const r = questionSchema.parse({ ...base, choices: ["one", "", "three", ""], correctIndex: 2 });
    expect(r.choices).toEqual([
      { key: "A", text: "one" },
      { key: "B", text: "three" },
    ]);
    expect(r.correctChoice).toBe("B");
    expect(r.prompt).toBe("What?");
    expect(r.explanation).toBeNull();
  });

  it("rejects a correct answer that points at an empty choice", () => {
    expect(questionSchema.safeParse({ ...base, choices: ["one", "", "three"], correctIndex: 1 }).success).toBe(false);
  });

  it("needs two choices", () => {
    expect(questionSchema.safeParse({ ...base, choices: ["one"], correctIndex: 0 }).success).toBe(false);
  });
});

describe("importPayloadSchema", () => {
  it("maps the original answer key onto re-keyed choices", () => {
    const r = importPayloadSchema.parse({
      target: { mode: "new", title: "Lesson" },
      questions: [{ number: 3, prompt: "Q", choices: [{ key: "A", text: "a" }, { key: "B", text: "b" }], correct: "B" }],
    });
    expect(r.questions[0].correctChoice).toBe("B");
  });

  it("rejects an answer that is not a choice", () => {
    const r = importPayloadSchema.safeParse({
      target: { mode: "new", title: "Lesson" },
      questions: [{ prompt: "Q", choices: [{ key: "A", text: "a" }, { key: "B", text: "b" }], correct: "D" }],
    });
    expect(r.success).toBe(false);
  });

  it("fingerprints ignore case and spacing", () => {
    expect(fingerprint("What  is it?", [{ text: "A" }])).toBe(fingerprint("what is it?", [{ text: " a " }]));
  });
});
