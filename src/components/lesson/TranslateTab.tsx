"use client";

import { useState } from "react";
import type { FullLesson } from "@/db/queries/lessons";
import { norm } from "@/lib/text";
import { Rich } from "../Rich";
import { SpeakerIcon, speakClass, useSpeaker } from "./shared";
import styles from "./lesson.module.css";

export function TranslateTab({
  items,
  answers,
  onCheck,
}: {
  items: FullLesson["trans"];
  /** Saved attempts; a sentence present here has been checked. */
  answers: Record<string, string>;
  onCheck: (translationId: string, answer: string) => void;
}) {
  return (
    <>
      <div className={styles.ph}>
        <h2>Luyện dịch Việt → Nhật</h2>
        <p>Gõ câu tiếng Nhật của bạn, rồi bấm “Kiểm tra / Xem gợi ý” để so với đáp án mẫu và các từ khóa bắt buộc.</p>
      </div>
      {!items.length && <p className={styles.empty}>Bài này chưa có câu luyện dịch.</p>}
      <div className={styles.tl}>
        {items.map((t, i) => (
          <Item key={t.id} t={t} n={i + 1} saved={answers[t.id]} onCheck={onCheck} />
        ))}
      </div>
    </>
  );
}

function Item({
  t,
  n,
  saved,
  onCheck,
}: {
  t: FullLesson["trans"][number];
  n: number;
  saved: string | undefined;
  onCheck: (translationId: string, answer: string) => void;
}) {
  const speaker = useSpeaker();
  const [text, setText] = useState(saved ?? "");
  const shown = saved !== undefined;
  const typed = text.trim().length > 0;

  return (
    <div className={styles.ti}>
      <div className={styles.vi}>
        <b>{n}</b>
        <span>{t.vi}</span>
      </div>
      <textarea
        lang="ja"
        value={text}
        maxLength={1000}
        onChange={(e) => setText(e.target.value)}
        placeholder="日本語で書いてみましょう…"
        aria-label={`Câu trả lời tiếng Nhật ${n}`}
      />
      <div className={styles.btnRow}>
        <button type="button" className="btn bl" onClick={() => onCheck(t.id, text)}>
          Kiểm tra / Xem gợi ý
        </button>
        {shown && (
          <button
            type="button"
            className={`btn gh ${styles.spBtn} ${speakClass(speaker.state)}`}
            aria-busy={speaker.state === "loading"}
            onClick={() => speaker.say(t.ja)}
          >
            <SpeakerIcon /> {speaker.state === "loading" ? "Đang tải giọng…" : "Nghe đáp án"}
          </button>
        )}
      </div>
      {shown && (
        <div className={styles.ans}>
          <p className={styles.lab}>Đáp án mẫu</p>
          <p className={styles.ansJa} lang="ja">
            <Rich text={t.ja} />
          </p>
          <ul className={styles.keys}>
            {t.keys.map((k) => {
              const has = typed ? norm(text).includes(norm(k.k)) : null;
              return (
                <li key={k.k} className={has == null ? "" : has ? styles.y : styles.n}>
                  <i aria-hidden="true">{has == null ? "•" : has ? "✓" : "✗"}</i>
                  <span>
                    <code lang="ja">{k.k}</code> — {k.d}
                    {has != null && <span className="sr-only">{has ? " (có trong câu của bạn)" : " (chưa có)"}</span>}
                  </span>
                </li>
              );
            })}
          </ul>
          {typed && (
            <p className={styles.muted}>
              ✓ = câu của bạn đã có từ khóa này. Đáp án có thể diễn đạt khác — hãy tự đối chiếu nghĩa.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
