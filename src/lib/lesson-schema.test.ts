import { describe, expect, it } from "vitest";
import sample from "../../scripts/seed-data/lesson-01.json";
import { lessonInputSchema } from "./lesson-schema";

describe("lessonInputSchema", () => {
  it("accepts the sample lesson from the original prototype", () => {
    const lesson = lessonInputSchema.parse(sample);
    expect(lesson.vocab).toHaveLength(36);
    expect(lesson.grammar).toHaveLength(9);
    expect(lesson.gquiz).toHaveLength(10);
    expect(lesson.trans).toHaveLength(5);
  });

  it("fills defaults for a minimal lesson", () => {
    const lesson = lessonInputSchema.parse({ title: "Bài thử", vocab: [{ w: "猫", m: "con mèo" }] });
    expect(lesson.level).toBe("N3");
    expect(lesson.grammar).toEqual([]);
    expect(lesson.vocab[0].dr).toEqual([]);
  });

  it("requires a title and at least one word with w and m", () => {
    expect(lessonInputSchema.safeParse({ vocab: [{ w: "猫", m: "mèo" }] }).success).toBe(false);
    expect(lessonInputSchema.safeParse({ title: "x", vocab: [] }).success).toBe(false);
    expect(lessonInputSchema.safeParse({ title: "x", vocab: [{ w: "猫" }] }).success).toBe(false);
  });

  it("rejects a quiz answer index outside the options", () => {
    const bad = {
      title: "x",
      vocab: [{ w: "猫", m: "mèo" }],
      gquiz: [{ q: "（　）", o: ["a", "b"], a: 2 }],
    };
    expect(lessonInputSchema.safeParse(bad).success).toBe(false);
  });
});
