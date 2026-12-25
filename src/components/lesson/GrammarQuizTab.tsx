import { Fragment } from "react";
import type { FullLesson } from "@/db/queries/lessons";
import { buildGrammarQuiz, splitBlank, type GrammarQuestion } from "@/lib/quiz";
import { Rich } from "../Rich";
import { Quiz } from "./Quiz";
import styles from "./lesson.module.css";

/** Shows the question with its blank replaced by "？" (or the answer once picked). */
function Question({ text, fill }: { text: string; fill: string }) {
  const parts = splitBlank(text);
  return parts.map((p, i) => (
    <Fragment key={i}>
      <Rich text={p} />
      {i < parts.length - 1 && (
        <span className={styles.blank}>
          <Rich text={fill} />
        </span>
      )}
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
  return (
    <Quiz<FullLesson["gquiz"][number], GrammarQuestion>
      source={items}
      build={(x) => buildGrammarQuiz(x)}
      min={1}
      empty="Bài này chưa có câu hỏi ngữ pháp."
      best={best}
      onFinish={onFinish}
      wrongTitle="Chưa đúng."
      question={(q, answered) => (
        <div className={styles.sentence}>
          {q.ctx && <p className={styles.info}>Tình huống: {q.ctx}</p>}
          <h2 lang="ja">
            <Question text={q.q} fill={answered ? q.right : "？"} />
          </h2>
        </div>
      )}
      explain={(q) =>
        q.ex && (
          <p>
            <Rich text={q.ex} />
          </p>
        )
      }
    />
  );
}
