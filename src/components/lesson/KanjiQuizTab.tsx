import type { FullLesson } from "@/db/queries/lessons";
import { buildKanjiQuiz, type KanjiQuestion } from "@/lib/quiz";
import { Cells } from "../Cells";
import { Rich, Word } from "../Rich";
import { Quiz } from "./Quiz";
import { SpeakButton, wordInfo } from "./shared";
import styles from "./lesson.module.css";

type V = FullLesson["vocab"][number];

export function KanjiQuizTab({
  vocab,
  best,
  onFinish,
  onWrong,
}: {
  vocab: V[];
  best: number | null;
  onFinish: (pct: number) => void;
  onWrong: (vocabId: string) => void;
}) {
  return (
    <Quiz<V, KanjiQuestion<V>>
      source={vocab}
      build={(v) => buildKanjiQuiz(v)}
      min={2}
      empty="Bài này chưa đủ từ có Kanji để làm quiz (cần ít nhất 2 từ có cách đọc)."
      best={best}
      onFinish={onFinish}
      onWrong={(q) => onWrong(q.v.id)}
      wrongTitle="Chưa đúng, từ này được thêm vào Cần ôn lại."
      question={({ type, v }) => (
        <div className={styles.ask}>
          <h2>{type === 0 ? "Từ này đọc là gì?" : "Từ này viết thế nào?"}</h2>
          {type === 0 ? (
            <Cells text={v.w} max={124} />
          ) : (
            <p>
              <b lang="ja">{v.r}</b>
              {v.m}
            </p>
          )}
        </div>
      )}
      explain={({ v }) => (
        <>
          <p className={styles.word}>
            <b lang="ja">
              <Word w={v.w} r={v.r} />
            </b>
            <SpeakButton text={v.r} />
            <span>{v.m}</span>
          </p>
          <p className={styles.info}>{wordInfo(v)}</p>
          {v.ex && (
            <p lang="ja" className={styles.exJa}>
              <Rich text={v.ex} />
            </p>
          )}
        </>
      )}
    />
  );
}
