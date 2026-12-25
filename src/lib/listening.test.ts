import { describe, expect, it } from "vitest";
import { formatTime, parseTime, parseTranscript, parseVideoId, pauseMs, pickSlowRate, setTimes, splitSentence, tidyTranscript } from "./listening";
import { listeningLessonSchema } from "./listening-schema";

// The shape of a textbook track copied from YouTube (the text is made up): spoken timestamps glued on,
// words cut by line breaks, a passage read three times with questions after the first reading.
const spoken = (sec: number) =>
  `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}${[sec >= 60 && `${Math.floor(sec / 60)} phút`, (sec % 60 > 0 || sec === 0) && `${sec % 60} giây`].filter(Boolean).join(", ")}`;
const reading = (at: number) =>
  (
    [
      [0, "1おはよう 朝起きると私はまず初めに"],
      [9, "部屋の窓を開けますね どうして窓を開けるのでしょうか"],
      [15, "それは部屋の空気を新しくし ますよという意味で"],
      [22, "続けます続けますと決めました これが楽しくて気持ちがいいのでだんだん"],
      [29, "長くなって三十分になったと言われてい ます ところで私の町で市場が開かれるようになっ"],
      [37, "たのは10年以上前の春です"],
      [44, "最初の頃は店を出す人は 野菜ではなくまず"],
      [50, "花を並べてお客さんに声をかけ たということです"],
    ] as [number, string][]
  ).map(([sec, text]) => spoken(at + sec) + text);
const TRACK = [
  ...reading(3),
  spoken(62) + "問題1-1 窓を開けるのはどうしてですか",
  spoken(70) + "ABCから一つ選んでください 寒くしますよ",
  spoken(82) + "B空気を新しくしますよ 外を見ますよ",
  spoken(120) + "市場は80年前にできました D",
  spoken(138) + "初めは花を並べ ました",
  ...reading(156),
  ...reading(223),
].join("\n");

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
  it("skips spoken timestamps glued between the timestamp and the text", () => {
    const r = parseTranscript(
      "0:033 giây1おはよう 朝\n0:1212 giây窓を\n1:021 phút, 2 giây問題1-1\n1:221 phút, 22 giâyBこれから\n2:002 phút春です\n1:02:031 giờ, 2 phút, 3 giây終わり\n1:02:051 hour, 2 minutes, 5 secondsはい",
      3_730_000,
    );
    expect(r.badLines).toEqual([]);
    expect(r.segments.map((s) => [s.startMs / 1000, s.script])).toEqual([
      [3, "1おはよう 朝"],
      [12, "窓を"],
      [62, "問題1-1"],
      [82, "Bこれから"],
      [120, "春です"],
      [3723, "終わり"],
      [3725, "はい"],
    ]);
  });
  it("does not take other digits after a time for a timestamp", () => {
    expect(parseTranscript("0:05 あ\n0:123 い\n0:077 phútう", 9_000).segments).toEqual([
      { startMs: 5_000, endMs: 9_000, script: "あ0:123 い0:077 phútう" },
    ]);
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

describe("tidyTranscript", () => {
  const tidy = (text: string, durationMs = 283_000) => tidyTranscript(parseTranscript(text, durationMs).segments);
  const scripts = (text: string) => tidy(text).segments.map((s) => s.script);

  it("turns a pasted textbook track into the sentences of its first reading", () => {
    const { segments, dropped } = tidy(TRACK);
    expect(segments.map((s) => s.script)).toEqual([
      "おはよう朝起きると私はまず初めに部屋の窓を開けますね。",
      "どうして窓を開けるのでしょうか。",
      "それは部屋の空気を新しくしますよという意味で続けます続けますと決めました。",
      "これが楽しくて気持ちがいいのでだんだん長くなって三十分になったと言われています。",
      "ところで私の町で市場が開かれるようになったのは10年以上前の春です。",
      "最初の頃は店を出す人は野菜ではなくまず花を並べてお客さんに声をかけたということです。",
    ]);
    expect(dropped).toEqual([{ startMs: 62_000, endMs: 283_000 }]);
    expect(segments[0].startMs).toBe(3_000);
    expect(segments.at(-1)!.endMs).toBe(62_000);
    segments.slice(1).forEach((s, i) => expect(s.startMs).toBe(segments[i].endMs));
    expect(listeningLessonSchema.safeParse({ title: "t", videoId: "9mgQjDRKg9w", durationMs: 283_000, sentences: segments }).success).toBe(true);
  });
  it("keeps the next passage after a re-reading", () => {
    const a = "0:01 朝ご飯を食べます\n0:05 学校へ行きます\n0:09 友達と話します\n";
    const again = "0:13 朝ごはんを食べます\n0:17 学校へ行きます\n0:21 友達と話します\n";
    const { segments, dropped } = tidy(a + again + "0:25 次は天気の話です");
    expect(segments.map((s) => s.script)).toEqual(["朝ご飯を食べます。", "学校へ行きます。", "友達と話します。", "次は天気の話です。"]);
    expect(dropped).toEqual([{ startMs: 13_000, endMs: 25_000 }]);
  });
  it("keeps drills whose sentences only look alike", () => {
    const drill = "本 水 車 花 犬 山".split(" ").map((w, i) => `0:${String(i * 4).padStart(2, "0")} これは${w}です`);
    expect(tidy(drill.join("\n")).segments).toHaveLength(6);
  });
  it("leaves the silence after the last words out", () => {
    expect(tidy("0:05 終わりです").segments).toEqual([{ startMs: 5_000, endMs: 9_000, script: "終わりです。" }]);
  });
  it("keeps a chorus and short repeated answers", () => {
    const song = "0:01 春が来ます\n0:05 花が咲きます\n0:09 はい、そうです\n0:13 夏が来ました\n0:17 花が咲きます\n0:21 はい、そうです";
    expect(tidy(song).segments).toHaveLength(6);
  });
  it("splits on punctuation, and does not end a sentence before が, から or a lone か", () => {
    expect(scripts("0:01 「そうですか。」と言った。お元気ですか？\n0:05 行きます\n0:06 が時間がありません\n0:09 寒いです から帰ります\n0:12 何です か [音楽]")).toEqual([
      "「そうですか。」",
      "と言った。",
      "お元気ですか？",
      "行きますが時間がありません。",
      "寒いですから帰ります。",
      "何ですか。",
    ]);
  });
  it("stops joining plain-style captions before they get too long", () => {
    const { segments } = tidy(Array.from({ length: 12 }, (_, i) => `0:${String(i * 5).padStart(2, "0")} 雨が降って`).join("\n"), 60_000);
    expect(segments.map((s) => s.endMs - s.startMs)).toEqual([19_000, 19_000, 19_000]);
  });
  it("drops only a track number, not a real one", () => {
    expect(scripts("0:01 1つ買います")).toEqual(["1つ買います。"]);
    expect(scripts("0:01 3時です")).toEqual(["3時です。"]);
    expect(scripts("0:01 This is\n0:03 a pen です")).toEqual(["This is a penです。"]);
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
