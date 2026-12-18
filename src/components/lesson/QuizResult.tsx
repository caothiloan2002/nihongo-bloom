import { resultMessage } from "@/lib/quiz";
import styles from "./lesson.module.css";

export function QuizResult({
  score,
  total,
  pct,
  best,
  onAgain,
}: {
  score: number;
  total: number;
  pct: number;
  best: number | null;
  onAgain: () => void;
}) {
  return (
    <div className={styles.res}>
      <div className={styles.ring} style={{ "--v": pct } as React.CSSProperties}>
        <span>{pct}%</span>
      </div>
      <h2>
        {score} / {total} câu đúng
      </h2>
      <p>{resultMessage(pct)}</p>
      <p className={styles.muted}>Điểm cao nhất: {Math.max(best ?? 0, pct)}%</p>
      <button type="button" className="btn pk" onClick={onAgain}>
        Làm lại (trộn câu mới)
      </button>
    </div>
  );
}
