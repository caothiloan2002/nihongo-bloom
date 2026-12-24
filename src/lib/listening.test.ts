import { describe, expect, it } from "vitest";
import { formatTime, parseTime, parseTranscript, parseVideoId, pauseMs, pickSlowRate, setTimes, splitSentence } from "./listening";
import { listeningLessonSchema } from "./listening-schema";

describe("parseVideoId", () => {
  it("reads every usual link, with or without other parameters", () => {
    for (const s of [
      "https://www.youtube.com/watch?v=9mgQjDRKg9w&list=PLAbTcHclIldSQeSn2UUORTvHFROf0p4Sz",
      "https://m.youtube.com/watch?list=x&v=9mgQjDRKg9w",
      "youtu.be/9mgQjDRKg9w?t=5",
      "https://www.youtube.com/embed/9mgQjDRKg9w",
      "https://youtube.com/shorts/9mgQjDRKg9w",
      " 9mgQjDRKg9w ",
    ])
      expect(parseVideoId(s), s).toBe("9mgQjDRKg9w");
  });
  it("refuses other sites and broken ids", () => {
    for (const s of ["", "abc", "https://evil.example/watch?v=9mgQjDRKg9w", "https://youtube.com.evil.example/embed/9mgQjDRKg9w", "https://youtube.com/watch?v=short", "https://www.youtube.com/playlist?list=PLAbTcHclIld"])
      expect(parseVideoId(s), s).toBeNull();
  });
});

it("parses and formats times", () => {
  expect(parseTime("1:05")).toBe(65_000);
  expect(parseTime("1:02:03")).toBe(3_723_000);
  expect(parseTime("0:12,3")).toBe(12_300);
  expect(parseTime("0:75")).toBeNull();
  expect(parseTime("5")).toBeNull();
  expect(formatTime(12_340)).toBe("0:12.3");
  expect(formatTime(59_980)).toBe("1:00.0");
  expect(formatTime(3_723_000, false)).toBe("1:02:03");
});

describe("parseTranscript", () => {
  it("reads text on the timestamp's line, glued to it, or on the lines below", () => {
    expect(parseTranscript("0:05 おはよう\r\n0:08こんにちは\r\n1:00:02\r\nまた\r\n明日", 3_605_000).segments).toEqual([
      { startMs: 5_000, endMs: 8_000, script: "おはよう" },
      { startMs: 8_000, endMs: 3_602_000, script: "こんにちは" },
      { startMs: 3_602_000, endMs: 3_605_000, script: "また明日" },
    ]);
  });
  it("skips YouTube's spoken timestamps", () => {
    const r = parseTranscript("0:05\n5 giây\nおはよう\n1:05\n1 phút, 5 giây\nこんにちは", 70_000);
    expect(r.segments.map((s) => s.script)).toEqual(["おはよう", "こんにちは"]);
    expect(r.badLines).toEqual([]);
  });
  it("joins segments of the same second", () => {
    expect(parseTranscript("0:05 あ\n0:05 い\n0:07 う", 9_000).segments).toEqual([
      { startMs: 5_000, endMs: 7_000, script: "あい" },
      { startMs: 7_000, endMs: 9_000, script: "う" },
    ]);
  });
  it("reports lines it cannot place", () => {
    const r = parseTranscript("Bản chép lời\n\n0:05 あ\n0:09\n0:03 い\n0:12 う", 20_000);
    expect(r.segments.map((s) => s.script)).toEqual(["あ", "う"]);
    expect(r.badLines).toEqual([1, 4, 5]);
  });
});

describe("splitSentence", () => {
  const s = { id: "x", startMs: 1000, endMs: 5000, script: "昔{むかし}は長い。今は短い。" };
  it("splits text and time, and keeps the first part's id", () => {
    const [a, b] = splitSentence(s, s.script.indexOf("今"))!;
    expect(a).toMatchObject({ id: "x", startMs: 1000, script: "昔{むかし}は長い。" });
    expect(b).toEqual({ startMs: a.endMs, endMs: 5000, script: "今は短い。" });
    expect(a.endMs).toBeGreaterThan(2500);
    expect(a.endMs).toBeLessThan(3500);
  });
  it("never cuts inside a furigana group", () => {
    for (let i = 1; i < 6; i++) expect(splitSentence(s, i)![0].script, String(i)).toBe("昔{むかし}");
  });
  it("refuses an empty side", () => {
    expect(splitSentence(s, 0)).toBeNull();
    expect(splitSentence(s, s.script.length)).toBeNull();
  });
});

it("gives time to repeat at the speed that was heard", () => {
  expect(pauseMs({ startMs: 0, endMs: 5000, pauseFactor: 1.2 }, 0.8)).toBe(7500);
  expect(pauseMs({ startMs: 0, endMs: 5000, pauseFactor: 1.2 }, 1)).toBe(6000);
});

it("falls back to the nearest slow speed", () => {
  expect(pickSlowRate([0.25, 0.5, 0.75, 1, 1.25])).toBe(0.75);
  expect(pickSlowRate([1])).toBeNull();
});

describe("listeningLessonSchema", () => {
  const lesson = (...times: [number, number][]) =>
    listeningLessonSchema.safeParse({
      title: "t",
      videoId: "9mgQjDRKg9w",
      durationMs: 60_000,
      sentences: times.map(([startMs, endMs]) => ({ startMs, endMs, script: "あ" })),
    });
  it("accepts sentences that touch", () => expect(lesson([0, 5000], [5000, 9000]).success).toBe(true));
  it.each([
    ["overlapping", [[0, 5000], [4900, 9000]]],
    ["past the end of the video", [[58_000, 61_500]]],
    ["shorter than half a second", [[0, 400]]],
    ["longer than 30 seconds", [[0, 31_000]]],
    ["backwards", [[5000, 4000]]],
    ["none", []],
  ] as [string, [number, number][]][])("refuses sentences: %s", (_, times) => expect(lesson(...times).success).toBe(false));
});

it("moves a shared boundary together, and leaves a gap when a sentence shrinks", () => {
  const list = [[0, 5000], [5000, 9000], [9500, 12_000]].map(([startMs, endMs]) => ({ startMs, endMs, script: "あ" }));
  const times = (l: typeof list) => l.map((s) => [s.startMs, s.endMs]);
  expect(times(setTimes(list, 1, { startMs: 4800 }))).toEqual([[0, 4800], [4800, 9000], [9500, 12_000]]);
  expect(times(setTimes(list, 0, { endMs: 5200 }))).toEqual([[0, 5200], [5200, 9000], [9500, 12_000]]);
  expect(times(setTimes(list, 0, { endMs: 4500 }))).toEqual([[0, 4500], [5000, 9000], [9500, 12_000]]);
  expect(times(setTimes(list, 1, { endMs: 9600 }))[2]).toEqual([9500, 12_000]); // a real overlap is left for the author to see
});
