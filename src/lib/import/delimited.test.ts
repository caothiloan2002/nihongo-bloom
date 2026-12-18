import { describe, expect, it } from "vitest";
import { detectDelimiter, guessColumns, mapRows, parseDelimited } from "./delimited";

describe("detectDelimiter", () => {
  it("recognises tab, comma and semicolon tables", () => {
    expect(detectDelimiter("連絡\tれんらく\tliên lạc\n予定\tよてい\tdự định")).toBe("\t");
    expect(detectDelimiter("連絡,れんらく,liên lạc\n予定,よてい,dự định")).toBe(",");
    expect(detectDelimiter("連絡;れんらく;liên lạc, tin tức\n予定;よてい;dự định")).toBe(";");
  });
});

describe("parseDelimited", () => {
  it("handles quoted cells with commas and escaped quotes", () => {
    expect(parseDelimited('a,"b, c","say ""hi"""\n\n d ,e', ",")).toEqual([
      ["a", "b, c", 'say "hi"'],
      ["d", "e"],
    ]);
  });
});

describe("guessColumns", () => {
  it("uses a header row when it names the columns", () => {
    const rows = parseDelimited("Từ\tCách đọc\tNghĩa\tGhi chú\n連絡\tれんらく\tliên lạc\tx", "\t");
    expect(guessColumns(rows)).toEqual({ hasHeader: true, map: ["w", "r", "m", ""] });
  });

  it("guesses from content without a header", () => {
    const rows = parseDelimited(
      "連絡\tれんらく\tliên lạc\tLIÊN LẠC\n予定\tよてい\tdự định\tDỰ ĐỊNH",
      "\t",
    );
    expect(guessColumns(rows)).toEqual({ hasHeader: false, map: ["w", "r", "m", "hv"] });
  });

  it("treats long Japanese text as an example sentence", () => {
    const rows = [["連絡", "liên lạc", "明日{あした}、会社{かいしゃ}に連絡{れんらく}します。"]];
    expect(guessColumns(rows).map).toEqual(["w", "m", "ex"]);
  });
});

describe("mapRows", () => {
  it("maps cells and flags rows without word or meaning", () => {
    const rows = [["h1", "h2"], ["連絡", "liên lạc"], ["予定", ""]];
    const out = mapRows(rows, ["w", "m"], true);
    expect(out).toEqual([
      { row: { w: "連絡", m: "liên lạc" }, error: null },
      { row: { w: "予定" }, error: "Thiếu nghĩa" },
    ]);
  });
});
