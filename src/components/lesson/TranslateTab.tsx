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
  if (!items.length) return <p className={styles.empty}>Bài này chưa có câu luyện dịch.</p>;
  return (
    <>
      <div className={styles.ph}>
        <h2>Dịch {items.length} câu sang tiếng Nhật</h2>
      </div>
      <ol className={styles.items}>
        {items.map((t, i) => (
          <Item key={t.id} t={t} n={i + 1} saved={answers[t.id]} onCheck={onCheck} />
        ))}
      </ol>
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
    <li>
      <b className="cell num" aria-hidden="true">
        {n}
      </b>
      <div className={styles.ti}>
        <h3>{t.vi}</h3>
        <textarea
          className="inp"
          lang="ja"
          value={text}
          maxLength={1000}
          onChange={(e) => setText(e.target.value)}
          placeholder="日本語で書いてみましょう…"
          aria-label={`Câu trả lời tiếng Nhật ${n}`}
        />
        <div className={styles.btnRow}>
          <button type="button" className="btn bl" onClick={() => onCheck(t.id, text)}>
            So với đáp án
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
            <h4>Đáp án mẫu</h4>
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
                      <code lang="ja">{k.k}</code>: {k.d}
                      {has != null && <span className="sr-only">{has ? " (có trong câu của bạn)" : " (chưa có)"}</span>}
                    </span>
                  </li>
                );
              })}
            </ul>
            {typed && (
              <p className={styles.info}>
                ✓ là từ khóa đã có trong câu của bạn. Có thể diễn đạt khác đáp án, hãy tự đối chiếu nghĩa.
              </p>
            )}
          </div>
        )}
      </div>
    </li>
  );
}
