import { describe, expect, it } from "vitest";
import { editorLessonSchema, emptyLesson, emptyQuiz, emptyVocab, fromLesson, toPayload, validateEditor } from "./editor-model";
import { lessonInputSchema } from "./lesson-schema";

const base = () => {
  const e = emptyLesson();
  e.title = "Bài 1";
  e.vocab[0] = { ...emptyVocab(), w: "連絡", m: "liên lạc", dr: "れんら, れいらく" };
  return e;
};

describe("toPayload", () => {
  it("drops blank rows and splits distractor lists", () => {
    const { lesson, ids } = toPayload(base());
    expect(lesson.vocab).toHaveLength(1);
    expect(lesson.vocab[0].dr).toEqual(["れんら", "れいらく"]);
    expect(ids.vocab).toEqual([null]);
  });

  it("removes empty quiz options and moves the answer index with them", () => {
    const e = base();
    e.gquiz = [{ ...emptyQuiz(), q: "（　）", o: ["", "A", "", "B"], a: 3 }];
    const q = toPayload(e).lesson.gquiz![0];
    expect(q.o).toEqual(["A", "B"]);
    expect(q.a).toBe(1);
  });

  it("keeps database ids of existing rows", () => {
    const e = base();
    e.vocab[0].id = "v-1";
    expect(toPayload(e).ids.vocab).toEqual(["v-1"]);
  });
});

describe("validateEditor", () => {
  it("accepts the minimum: a title and one word with meaning", () => {
    expect(validateEditor(base()).issues).toEqual([]);
  });

  it("points issues at the step and the original row number", () => {
    const e = base();
    e.vocab[2] = { ...emptyVocab(), w: "予定" }; // row 3, rows 2 is blank and skipped
    const { issues } = validateEditor(e);
    expect(issues).toEqual([{ step: "vocab", row: 2, message: "Từ vựng dòng 3: Thiếu nghĩa (m)" }]);
  });

  it("flags a quiz whose chosen answer is an empty box", () => {
    const e = base();
    e.gquiz = [{ ...emptyQuiz(), q: "（　）", o: ["A", "B", "", ""], a: 2 }];
    expect(validateEditor(e).issues[0]).toMatchObject({ step: "gquiz", row: 0 });
  });

  it("requires a title", () => {
    const e = base();
    e.title = " ";
    expect(validateEditor(e).issues[0].step).toBe("info");
  });
});

describe("fromLesson", () => {
  it("round-trips a lesson through the editor", () => {
    const lesson = lessonInputSchema.parse({
      no: 3,
      title: "T",
      vocab: [{ w: "a", m: "b", dk: ["x", "y"] }],
      gquiz: [{ q: "q", o: ["1", "2", "3", "4"], a: 2 }],
      trans: [{ vi: "v", ja: "j", keys: [{ k: "k" }] }],
    });
    const e = fromLesson(lesson);
    expect(editorLessonSchema.safeParse(e).success).toBe(true);
    expect(lessonInputSchema.parse(toPayload(e).lesson)).toEqual(lesson);
  });
});
