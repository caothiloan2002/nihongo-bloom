"use client";

import { useEffect, useEffectEvent, useState } from "react";
import type { FullLesson } from "@/db/queries/lessons";
import { shuffle } from "@/lib/quiz";
import { hasKanji } from "@/lib/text";
import { Cells } from "../Cells";
import { Rich } from "../Rich";
import type { VocabState } from "./LessonView";
import { Progress, SpeakButton, useToast, wordInfo } from "./shared";
import styles from "./lesson.module.css";

type Filter = "all" | "new" | "review";
const FILTERS: [Filter, string][] = [
  ["all", "tất cả thẻ"],
  ["new", "thẻ chưa thuộc"],
  ["review", "thẻ cần ôn lại"],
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
  const [showReading, setShowReading] = useState(false);

  const deck = order.filter((v) =>
    filter === "all" ? true : filter === "review" ? state[v.id] === "review" : state[v.id] !== "known",
  );
  const idx = i < deck.length ? i : 0;
  const v = deck[idx];
  const known = vocab.filter((x) => state[x.id] === "known").length;
  const review = vocab.filter((x) => state[x.id] === "review").length;

  const show = (n: number) => {
    setI(n);
    setFlip(false);
  };
  const go = (step: number) => {
    const n = deck.length || 1;
    show((idx + step + n) % n);
  };

  const mark = (m: "known" | "review") => {
    if (!v) return;
    onMark(v.id, m);
    // In a filtered view a word marked known leaves the deck, so the same index already shows the next card.
    const leaves = filter !== "all" && m === "known";
    if (!leaves) go(1);
    else show(idx >= deck.length - 1 ? 0 : idx);
  };

  // Space/Enter flips, arrows move, 1/2 mark. Space/Enter on a focused control keeps its normal meaning.
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    const on = (e.target as HTMLElement).closest("input, textarea, select, button, a, summary");
    if (e.ctrlKey || e.metaKey || e.altKey || (on && on.matches("input, textarea, select"))) return;
    if (e.key === "ArrowRight") go(1);
    else if (e.key === "ArrowLeft") go(-1);
    else if (e.repeat) return;
    else if (flip && e.key === "1") mark("review");
    else if (flip && e.key === "2") mark("known");
    else if (!on && (e.key === " " || e.key === "Enter")) {
      e.preventDefault();
      setFlip((f) => !f);
    }
  });
  useEffect(() => {
    const handler = (e: KeyboardEvent) => onKey(e);
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, []);

  const tag = v && (
    <span className={styles.tag}>
      Thẻ {idx + 1} trên {deck.length}
      {state[v.id] && <b className={styles[state[v.id]]}>{state[v.id] === "known" ? "Đã thuộc" : "Cần ôn lại"}</b>}
    </span>
  );

  return (
    <>
      <div className={styles.fctop}>
        <h2 className="sr-only">Flashcard</h2>
        <span className={styles.known}>{known} đã thuộc</span>
        <span className={styles.review}>{review} cần ôn lại</span>
        <span>{vocab.length - known - review} chưa đánh dấu</span>
        <div className={styles.fctools}>
          <label>
            <span aria-hidden="true">Học</span>
            <select
              className="inp"
              aria-label="Học"
              value={filter}
              onChange={(e) => {
                setFilter(e.target.value as Filter);
                show(0);
              }}
            >
              {FILTERS.map(([k, t]) => (
                <option key={k} value={k}>
                  {t}
                </option>
              ))}
            </select>
          </label>
          <button type="button" className={styles.link} aria-pressed={showReading} onClick={() => setShowReading((x) => !x)}>
            {showReading ? "Ẩn" : "Hiện"} cách đọc
          </button>
          <button
            type="button"
            className={styles.link}
            onClick={() => {
              setOrder((o) => shuffle(o));
              show(0);
              toast("Đã trộn thẻ");
            }}
          >
            Trộn thẻ
          </button>
        </div>
      </div>
      <Progress known={known} review={review} total={vocab.length} />

      {!v ? (
        <p className={styles.empty}>Không còn thẻ nào trong nhóm này. Chọn “tất cả thẻ” để học lại.</p>
      ) : (
        <div className={styles.fcrow}>
          <button type="button" className={styles.ico} onClick={() => go(-1)} aria-label="Thẻ trước">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="m15 5-7 7 7 7" />
            </svg>
          </button>
          {/* Clicking the card is a shortcut; the button below does the same for keyboards and screen readers. */}
          <div className={`${styles.fc} ${flip ? styles.flip : ""}`} onClick={() => setFlip((f) => !f)}>
            {/* Keyed by card, so moving on shows the next front at once instead of turning back past its answer. */}
            <div className={styles.fci} key={v.id}>
              <div className={styles.face} inert={flip}>
                {tag}
                <SpeakButton text={v.r || v.w} />
                <div className={styles.front}>
                  <Cells text={v.w} />
                  {showReading && hasKanji(v.w) && (
                    <p className={styles.rd} lang="ja">
                      {v.r}
                    </p>
                  )}
                </div>
              </div>
              <div className={`${styles.face} ${styles.back}`} inert={!flip}>
                {tag}
                <SpeakButton text={v.r || v.w} />
                <p className={styles.bw} lang="ja">
                  {v.w} {v.r && v.r !== v.w && <span className={styles.rd}>{v.r}</span>}
                </p>
                <p className={styles.mn}>{v.m}</p>
                <p className={styles.info}>{wordInfo(v)}</p>
                {v.ex && (
                  <>
                    <p className={styles.exJa} lang="ja">
                      <Rich text={v.ex} />
                    </p>
                    <p className={styles.info}>{v.exv}</p>
                  </>
                )}
              </div>
            </div>
          </div>
          <button type="button" className={styles.ico} onClick={() => go(1)} aria-label="Thẻ sau">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="m9 5 7 7-7 7" />
            </svg>
          </button>
          <div className={styles.fcnav}>
            {flip ? (
              <>
                <button key="review" type="button" className="btn rv" onClick={() => mark("review")}>
                  Cần ôn lại <kbd>1</kbd>
                </button>
                <button key="known" type="button" className="btn bl" onClick={() => mark("known")}>
                  Đã thuộc <kbd>2</kbd>
                </button>
              </>
            ) : (
              <button key="flip" type="button" className="btn bl" onClick={() => setFlip(true)}>
                Lật thẻ <kbd>Space</kbd>
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );
}
