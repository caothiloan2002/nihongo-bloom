import { describe, expect, it } from "vitest";
import sample from "../../scripts/seed-data/lesson-01.json";
import { buildGrammarQuiz, splitBlank, buildKanjiQuiz, percent, shuffle } from "./quiz";

const vocab = sample.vocab.map((v, i) => ({
  id: String(i),
  w: v.w,
  r: v.r ?? "",
  m: v.m,
  lvl: v.lvl ?? "",
  dr: v.dr ?? [],
  dk: v.dk ?? [],
}));

describe("buildKanjiQuiz", () => {
  const qs = buildKanjiQuiz(vocab);

  it("builds up to 12 questions alternating types", () => {
    expect(qs).toHaveLength(12);
    expect(qs.map((q) => q.type)).toEqual([0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1]);
  });

  it("gives 4 distinct options including the right answer", () => {
    for (const q of qs) {
      expect(q.opts).toHaveLength(4);
      expect(new Set(q.opts).size).toBe(4);
      expect(q.opts).toContain(q.right);
      expect(q.right).toBe(q.type === 0 ? q.v.r : q.v.w);
    }
  });

  it("skips words without kanji or reading", () => {
    expect(qs.every((q) => q.v.w !== "イメージ(する)" && q.v.r)).toBe(true);
  });

  it("returns nothing when no word qualifies", () => {
    expect(buildKanjiQuiz([{ id: "1", w: "カウンター", r: "", m: "quầy", lvl: "N3", dr: [], dk: [] }])).toEqual([]);
  });
});

describe("buildGrammarQuiz", () => {
  it("keeps the right answer after shuffling", () => {
    const items = sample.gquiz.map((q, i) => ({ id: String(i), ctx: q.ctx, q: q.q, o: q.o, a: q.a, ex: q.ex }));
    for (const q of buildGrammarQuiz(items)) {
      expect(q.right).toBe(q.o[q.a]);
      expect([...q.opts].sort()).toEqual([...q.o].sort());
    }
  });
});

describe("helpers", () => {
  it("shuffle keeps all items", () => {
    expect(shuffle([1, 2, 3, 4]).sort()).toEqual([1, 2, 3, 4]);
  });
  it("percent rounds and handles zero", () => {
    expect(percent(2, 3)).toBe(67);
    expect(percent(0, 0)).toBe(0);
  });
});

it("splits a grammar question at its blank, keeping furigana markup whole", () => {
  expect(splitBlank("健康{けんこう}のために（　）います。")).toEqual(["健康{けんこう}のために", "います。"]);
  expect(splitBlank("[[毎日]]歩{ある}く[[こと( )]]。")).toEqual(["[[毎日]]歩{ある}くこと", "。"]);
  expect(splitBlank("正しい文はどれですか。")).toEqual(["正しい文はどれですか。"]);
});
