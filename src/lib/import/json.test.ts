import { describe, expect, it } from "vitest";
import { extractJson, parseLessonJson } from "./json";

const lesson = { title: "Bài 1", vocab: [{ w: "連絡", m: "liên lạc" }] };

describe("extractJson", () => {
  it("strips code fences and chatter around an AI answer", () => {
    const text = 'Đây là JSON:\n```json\n{"a":1}\n```\nChúc bạn học tốt!';
    expect(extractJson(text)).toBe('{"a":1}');
  });
});

describe("parseLessonJson", () => {
  it("accepts one lesson or an array of lessons", () => {
    const one = parseLessonJson(JSON.stringify(lesson));
    expect(one.ok && one.lessons).toHaveLength(1);
    const many = parseLessonJson(JSON.stringify([lesson, { ...lesson, title: "Bài 2" }]));
    expect(many.ok && many.lessons.map((l) => l.title)).toEqual(["Bài 1", "Bài 2"]);
  });

  it("does not take ids from imported JSON", () => {
    const r = parseLessonJson(JSON.stringify({ ...lesson, id: "evil", vocab: [{ id: "x", w: "a", m: "b" }] }));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.lessons[0]).not.toHaveProperty("id");
      expect(r.lessons[0].vocab[0]).not.toHaveProperty("id");
    }
  });

  it("points at the row and the missing key", () => {
    const r = parseLessonJson(JSON.stringify({ title: "T", vocab: [{ w: "a", m: "b" }, { w: "c" }] }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors).toContain('vocab[1] thiếu "m"');
  });

  it("prefixes errors with the lesson number for arrays", () => {
    const r = parseLessonJson(JSON.stringify([lesson, { vocab: [] }]));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.every((e) => e.startsWith("Bài 2: "))).toBe(true);
  });

  it("reports broken JSON and empty input", () => {
    expect(parseLessonJson("{title:")).toMatchObject({ ok: false });
    expect(parseLessonJson("  ")).toEqual({ ok: false, errors: ["Chưa có dữ liệu."] });
  });

  it("refuses input over the size limit", () => {
    const r = parseLessonJson("x".repeat(1_000_001));
    expect(r.ok).toBe(false);
  });
});
