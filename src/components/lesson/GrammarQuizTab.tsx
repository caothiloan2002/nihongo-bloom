"use client";

import { Fragment, useEffect, useState } from "react";
import type { FullLesson } from "@/db/queries/lessons";
import { buildGrammarQuiz, percent, type GrammarQuestion } from "@/lib/quiz";
import { Rich } from "../Rich";
import { QuizResult } from "./QuizResult";
import { Bar } from "./shared";
import styles from "./lesson.module.css";

type State = { qs: GrammarQuestion[]; i: number; score: number; pick: number | null };
const BLANK = /（　）|\(\s*\)/;

/** Shows the question with its blank replaced by "？" (or the answer once picked). */
function Question({ text, fill }: { text: string; fill: string }) {
  const parts = text.split(BLANK);
  return parts.map((p, i) => (
    <Fragment key={i}>
      {p}
      {i < parts.length - 1 && <span className={styles.blank}>{fill}</span>}
    </Fragment>
  ));
}

export function GrammarQuizTab({
  items,
  best,
  onFinish,
}: {
  items: FullLesson["gquiz"];
  best: number | null;
  onFinish: (pct: number) => void;
}) {
  const [s, setS] = useState<State | null>(null);
  const start = () => setS({ qs: buildGrammarQuiz(items), i: 0, score: 0, pick: null });
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(start, [items]);

  if (!s) return null;
  if (!s.qs.length) return <p className={styles.empty}>Bài này chưa có câu hỏi ngữ pháp.</p>;
  if (s.i >= s.qs.length) {
    const pct = percent(s.score, s.qs.length);
    return <QuizResult score={s.score} total={s.qs.length} pct={pct} best={best} onAgain={start} />;
  }

  const q = s.qs[s.i];
  const answered = s.pick != null;
  const correct = answered && q.opts[s.pick!] === q.right;
  const long = q.opts.some((o) => o.length > 14);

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
      <div className={`${styles.qcard} ${styles.left}`}>
        {q.ctx && <div className={styles.ctx}>Tình huống: {q.ctx}</div>}
        <div className={styles.qq} lang="ja">
          <Question text={q.q} fill={answered ? q.right : "？"} />
        </div>
      </div>
      <div className={`${styles.opts} ${long ? styles.one : ""}`}>
        {q.opts.map((o, n) => (
          <button
            key={o}
            type="button"
            lang="ja"
            disabled={answered}
            onClick={() => pick(n)}
            className={`${styles.opt} ${styles.small} ${answered && o === q.right ? styles.ok : answered && n === s.pick ? styles.bad : ""}`}
          >
            <b>{n + 1}</b>
            {o}
          </button>
        ))}
      </div>
      {answered && (
        <>
          <div className={`${styles.expl} ${correct ? "" : styles.no}`} role="status">
            <h4>
              {correct ? (
                "Chính xác!"
              ) : (
                <>
                  Chưa đúng — đáp án: <span lang="ja">{q.right}</span>
                </>
              )}
            </h4>
            {q.ex && (
              <p>
                <Rich text={q.ex} />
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
