"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { percent } from "@/lib/quiz";
import { plain } from "@/lib/text";
import { Rich } from "../Rich";
import { QuizResult } from "./QuizResult";
import styles from "./lesson.module.css";

type Question = { right: string; opts: string[] };
type State<Q> = { qs: Q[]; i: number; results: boolean[]; pick: number | null };

type Props<S, Q> = {
  source: readonly S[];
  build: (source: readonly S[]) => Q[];
  /** Fewer questions than this shows `empty` instead. */
  min: number;
  empty: string;
  best: number | null;
  onFinish: (pct: number) => void;
  onWrong?: (q: Q) => void;
  wrongTitle: string;
  question: (q: Q, answered: boolean) => React.ReactNode;
  explain: (q: Q) => React.ReactNode;
};

/** One multiple-choice quiz: questions, answer keys 1–4, explanation, result. Shared by both quiz tabs. */
export function Quiz<S, Q extends Question>({ source, build, min, empty, best, onFinish, onWrong, wrongTitle, question, explain }: Props<S, Q>) {
  const [s, setS] = useState<State<Q> | null>(null);
  const start = () => setS({ qs: build(source), i: 0, results: [], pick: null });

  // Built after mount: shuffling during render would differ between server and client. This effect also runs
  // when the tab is shown again or the page refreshes, so only a changed lesson restarts the quiz.
  const startFor = useRef("");
  const restart = useEffectEvent(start);
  useEffect(() => {
    const content = JSON.stringify(source);
    if (startFor.current === content) return;
    startFor.current = content;
    restart();
  }, [source]);

  const q = s?.qs[s.i];
  const answered = s?.pick != null;

  const pick = (n: number) => {
    if (!s || !q || answered || n >= q.opts.length) return;
    const ok = q.opts[n] === q.right;
    setS({ ...s, pick: n, results: [...s.results, ok] });
    if (!ok) onWrong?.(q);
  };

  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if ((e.target as HTMLElement).closest("input, textarea, select")) return;
    if (/^[1-9]$/.test(e.key)) pick(Number(e.key) - 1);
  });
  useEffect(() => {
    const handler = (e: KeyboardEvent) => onKey(e);
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, []);

  if (!s) return null;
  if (s.qs.length < min) return <p className={styles.empty}>{empty}</p>;

  const total = s.qs.length;
  const score = s.results.filter(Boolean).length;
  if (!q) return <QuizResult score={score} total={total} pct={percent(score, total)} best={best} onAgain={start} />;

  const correct = answered && s.results[s.i];
  const next = () => {
    if (s.i + 1 >= total) onFinish(percent(score, total));
    setS({ ...s, i: s.i + 1, pick: null });
  };

  return (
    <div className={styles.qz}>
      <div className={styles.qtop}>
        <span>
          Câu {s.i + 1} trên {total}
        </span>
        <div className={styles.ticks} aria-hidden="true">
          {s.qs.map((_, i) => (
            <i key={i} className={i < s.results.length ? (s.results[i] ? styles.hit : styles.miss) : i === s.i ? styles.now : ""} />
          ))}
        </div>
        <span>Đúng {score}</span>
      </div>
      {question(q, answered)}
      <div className={`${styles.opts} ${q.opts.some((o) => plain(o).length > 14) ? styles.one : ""}`}>
        {q.opts.map((o, n) => {
          const right = answered && o === q.right;
          const wrong = answered && !right && n === s.pick;
          return (
            <button
              key={o}
              type="button"
              lang="ja"
              disabled={answered}
              onClick={() => pick(n)}
              className={`${styles.opt} ${right ? styles.ok : wrong ? styles.bad : ""}`}
            >
              <kbd>{n + 1}</kbd>
              <span>
                <Rich text={o} />
              </span>
              {(right || wrong) && <small lang="vi">{right ? "Đáp án" : "Bạn chọn"}</small>}
            </button>
          );
        })}
      </div>
      {answered && (
        <div className={`${styles.expl} ${correct ? "" : styles.no}`}>
          <div role="status">
            <h3>{correct ? "Chính xác!" : wrongTitle}</h3>
            {explain(q)}
          </div>
          <button type="button" className="btn bl" onClick={next} autoFocus>
            {s.i + 1 < total ? "Câu tiếp" : "Xem kết quả"} <kbd>Enter</kbd>
          </button>
        </div>
      )}
    </div>
  );
}
