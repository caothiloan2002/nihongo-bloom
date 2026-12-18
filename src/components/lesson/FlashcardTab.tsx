"use client";

import { useEffect, useEffectEvent, useState } from "react";
import type { FullLesson } from "@/db/queries/lessons";
import { percent, shuffle } from "@/lib/quiz";
import { Rich, Word } from "../Rich";
import type { VocabState } from "./LessonView";
import { Bar, SpeakButton, useToast } from "./shared";
import styles from "./lesson.module.css";

type Filter = "all" | "new" | "review";
const FILTERS: [Filter, string][] = [
  ["all", "Tất cả"],
  ["new", "Chưa thuộc"],
  ["review", "Cần ôn lại"],
];

export function FlashcardTab({
  vocab,
  state,
  onMark,
}: {
  vocab: FullLesson["vocab"];
  state: VocabState;
  onMark: (vocabId: string, s: "known" | "review") => void;
}) {
  const toast = useToast();
  const [order, setOrder] = useState(vocab);
  const [filter, setFilter] = useState<Filter>("all");
  const [i, setI] = useState(0);
  const [flip, setFlip] = useState(false);
  const [hideReading, setHideReading] = useState(true);

  const deck = order.filter((v) =>
    filter === "all" ? true : filter === "review" ? state[v.id] === "review" : state[v.id] !== "known",
  );
  const idx = i < deck.length ? i : 0;
  const v = deck[idx];
  const known = vocab.filter((x) => state[x.id] === "known").length;
  const pct = percent(known, vocab.length);

  const go = (step: number) => {
    const n = deck.length || 1;
    setI((idx + step + n) % n);
    setFlip(false);
  };

  const mark = (m: "known" | "review") => {
    if (!v) return;
    onMark(v.id, m);
    // Like the prototype: in "all" (or when re-marking in "review") advance; in filtered views the
    // card leaves the deck, so the same index already shows the next card.
    const leaves = (filter === "new" && m === "known") || (filter === "review" && m === "known");
    if (!leaves) setI((idx + 1) % Math.max(1, deck.length));
    else if (idx >= deck.length - 1) setI(0);
    setFlip(false);
  };

  // Keyboard: Space/Enter flips, arrows move. Ignored while typing or on another control.
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if ((e.target as HTMLElement).closest("input, textarea, select, button, a")) return;
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      setFlip((f) => !f);
    } else if (e.key === "ArrowRight") go(1);
    else if (e.key === "ArrowLeft") go(-1);
  });
  useEffect(() => {
    const handler = (e: KeyboardEvent) => onKey(e);
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, []);

  return (
    <>
      <div className={styles.ph}>
        <h2>Flashcard</h2>
        <div className={styles.seg} role="group" aria-label="Lọc thẻ">
          {FILTERS.map(([k, t]) => (
            <button
              key={k}
              type="button"
              className={filter === k ? styles.on : ""}
              aria-pressed={filter === k}
              onClick={() => {
                setFilter(k);
                setI(0);
                setFlip(false);
              }}
            >
              {t}
            </button>
          ))}
        </div>
        <p>
          Đã thuộc {known}/{vocab.length} từ ({pct}%)
        </p>
      </div>
      <Bar pct={pct} />

      {!v ? (
        <p className={styles.empty}>Không còn thẻ nào trong bộ lọc này. Chọn “Tất cả” để học lại.</p>
      ) : (
        <>
          <button
            type="button"
            className={`${styles.fc} ${flip ? styles.flip : ""}`}
            onClick={() => setFlip((f) => !f)}
            aria-label={flip ? "Lật về mặt trước" : "Lật thẻ"}
          >
            <div className={styles.fci}>
              <div className={`${styles.face} ${styles.front} ${hideReading ? styles.noread : ""}`} aria-hidden={flip}>
                <span className={styles.tag}>
                  {idx + 1} / {deck.length}
                </span>
                {state[v.id] === "known" && <span className={`chip ${styles.mk}`}>Đã thuộc</span>}
                {state[v.id] === "review" && <span className={`chip pk ${styles.mk}`}>Cần ôn lại</span>}
                <div>
                  <div className={styles.big} lang="ja">
                    <Word w={v.w} r={v.r} />
                  </div>
                  <div className={styles.hint}>Chạm để lật thẻ</div>
                </div>
              </div>
              <div className={`${styles.face} ${styles.back}`} aria-hidden={!flip}>
                <span className={styles.tag}>
                  {idx + 1} / {deck.length}
                </span>
                <div className={styles.rd} lang="ja">
                  {v.r || v.w}
                </div>
                <div className={styles.mn}>{v.m}</div>
                <div>
                  {v.pos && <span className="chip">{v.pos}</span>} {v.hv && <span className="chip gy">{v.hv}</span>}
                </div>
                {v.ex && (
                  <div className={styles.ex}>
                    <p lang="ja">
                      <Rich text={v.ex} />
                    </p>
                    <p className={styles.exv}>{v.exv}</p>
                  </div>
                )}
              </div>
            </div>
          </button>

          <div className={styles.fcnav}>
            <button type="button" className="btn gh" onClick={() => go(-1)} aria-label="Thẻ trước">
              ← Trước
            </button>
            <button type="button" className="btn gh" onClick={() => setHideReading((h) => !h)}>
              {hideReading ? "Hiện" : "Ẩn"} cách đọc
            </button>
            <SpeakButton text={v.r || v.w} />
            <button type="button" className="btn pk" onClick={() => mark("review")}>
              Cần ôn lại
            </button>
            <button type="button" className="btn bl" onClick={() => mark("known")}>
              Đã thuộc
            </button>
            <button type="button" className="btn gh" onClick={() => go(1)} aria-label="Thẻ sau">
              Sau →
            </button>
            <button
              type="button"
              className="btn gh"
              onClick={() => {
                setOrder((o) => shuffle(o));
                setI(0);
                setFlip(false);
                toast("Đã trộn thẻ");
              }}
            >
              Trộn thẻ
            </button>
          </div>
          <p className={styles.hint}>Phím tắt: Space để lật · ← → để chuyển thẻ</p>
        </>
      )}
    </>
  );
}
