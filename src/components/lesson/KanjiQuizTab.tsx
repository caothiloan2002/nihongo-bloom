"use client";

import { useEffect, useState } from "react";
import type { FullLesson } from "@/db/queries/lessons";
import { buildKanjiQuiz, percent, type KanjiQuestion } from "@/lib/quiz";
import { Rich, Word } from "../Rich";
import { QuizResult } from "./QuizResult";
import { Bar, SpeakButton } from "./shared";
import styles from "./lesson.module.css";

type V = FullLesson["vocab"][number];
type State = { qs: KanjiQuestion<V>[]; i: number; score: number; pick: number | null };

export function KanjiQuizTab({
  vocab,
  best,
  onFinish,
}: {
  vocab: FullLesson["vocab"];
  best: number | null;
  onFinish: (pct: number) => void;
}) {
  // Built after mount: shuffling during render would differ between server and client.
  const [s, setS] = useState<State | null>(null);
  const start = () => setS({ qs: buildKanjiQuiz(vocab), i: 0, score: 0, pick: null });
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(start, [vocab]);

  if (!s) return null;
  if (s.qs.length < 2)
    return <p className={styles.empty}>Bài này chưa đủ từ có Kanji để làm quiz (cần ít nhất 2 từ có cách đọc).</p>;

  if (s.i >= s.qs.length) {
    const pct = percent(s.score, s.qs.length);
    return <QuizResult score={s.score} total={s.qs.length} pct={pct} best={best} onAgain={start} />;
  }

  const q = s.qs[s.i];
  const v = q.v;
  const answered = s.pick != null;
  const correct = answered && q.opts[s.pick!] === q.right;

  const pick = (n: number) => {
    if (answered) return;
    setS({ ...s, pick: n, score: s.score + (q.opts[n] === q.right ? 1 : 0) });
  };
  const next = () => {
    const i = s.i + 1;
    if (i >= s.qs.length) onFinish(percent(s.score, s.qs.length));
    setS({ ...s, i, pick: null });
  };

  return (
    <div className={styles.qz}>
      <div className={styles.qtop}>
        <span>
          Câu {s.i + 1} / {s.qs.length}
        </span>
        <span>Đúng: {s.score}</span>
      </div>
      <Bar pct={(s.i / s.qs.length) * 100} />
      <div className={styles.qcard}>
        {q.type === 0 ? (
          <>
            <div className={styles.ask}>Dạng 1 · Nhìn Kanji → chọn cách đọc đúng</div>
            <div className={styles.qbig} lang="ja">
              {v.w}
            </div>
          </>
        ) : (
          <>
            <div className={styles.ask}>Dạng 2 · Nhìn cách đọc và nghĩa → chọn mặt chữ Kanji đúng</div>
            <div className={styles.qmid} lang="ja">
              {v.r}
            </div>
            <div className={styles.sub}>“{v.m}”</div>
          </>
        )}
      </div>
      <div className={styles.opts}>
        {q.opts.map((o, n) => (
          <button
            key={o}
            type="button"
            lang="ja"
            disabled={answered}
            onClick={() => pick(n)}
            className={`${styles.opt} ${answered && o === q.right ? styles.ok : answered && n === s.pick ? styles.bad : ""}`}
          >
            <b>{n + 1}</b>
            {o}
          </button>
        ))}
      </div>
      {answered && (
        <>
          <div className={`${styles.expl} ${correct ? "" : styles.no}`} role="status">
            <h4>{correct ? "Chính xác!" : "Chưa đúng."}</h4>
            <p lang="ja" style={{ fontSize: 22 }}>
              <Word w={v.w} r={v.r} /> <SpeakButton text={v.r} small />
            </p>
            <p>
              Âm Hán Việt: <b>{v.hv || "—"}</b> · Nghĩa: <b>{v.m}</b>
              {v.pos && ` · ${v.pos}`}
            </p>
            {!correct && (
              <p>
                Bạn chọn <b lang="ja">{q.opts[s.pick!]}</b>, đáp án đúng là <b lang="ja">{q.right}</b>.
              </p>
            )}
            {v.ex && (
              <p lang="ja">
                <Rich text={v.ex} />
              </p>
            )}
          </div>
          <button type="button" className={`btn bl ${styles.next}`} onClick={next} autoFocus>
            {s.i + 1 < s.qs.length ? "Câu tiếp →" : "Xem kết quả"}
          </button>
        </>
      )}
    </div>
  );
}
