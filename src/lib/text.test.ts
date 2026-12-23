import { describe, expect, it } from "vitest";
import { fold, hasKanji, norm, parseRich, plain } from "./text";

describe("parseRich", () => {
  it("parses highlight and furigana like the prototype's rich()", () => {
    expect(parseRich("好きな色で[[性格{せいかく}]]が分かる")).toEqual([
      { highlight: false, parts: [{ text: "好きな色で" }] },
      { highlight: true, parts: [{ text: "性格", ruby: "せいかく" }] },
      { highlight: false, parts: [{ text: "が分かる" }] },
    ]);
  });

  it("attaches furigana only to the kanji run before the braces", () => {
    expect(parseRich("[[違{ちが}います]]")[0].parts).toEqual([{ text: "違", ruby: "ちが" }, { text: "います" }]);
  });

  it("keeps markup-looking HTML as plain text", () => {
    expect(parseRich("<img src=x onerror=alert(1)>")).toEqual([
      { highlight: false, parts: [{ text: "<img src=x onerror=alert(1)>" }] },
    ]);
  });

  it("handles empty input", () => {
    expect(parseRich("")).toEqual([]);
    expect(parseRich(undefined)).toEqual([]);
  });
});

describe("plain / hasKanji / norm", () => {
  it("strips markup", () => {
    expect(plain("[[明{あか}るい]]色")).toBe("明るい色");
  });
  it("detects kanji", () => {
    expect(hasKanji("イメージ")).toBe(false);
    expect(hasKanji("人々")).toBe(true);
  });
  it("normalizes answers for keyword matching", () => {
    expect(norm("勉強すれば、 する ほど。")).toBe("勉強すればするほど");
  });
});

describe("fold", () => {
  it("ignores Vietnamese accents but keeps Japanese voicing marks", () => {
    expect(fold("Tính cách ĐỎ")).toBe("tinh cach do");
    expect(fold("tính cách")).toBe("tinh cach"); // decomposed input
    expect(fold("ちがう")).toBe("ちがう");
    expect(fold("ちがう")).not.toBe(fold("ちかう"));
  });
});
