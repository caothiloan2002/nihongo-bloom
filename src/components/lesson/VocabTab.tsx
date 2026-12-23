"use client";

import { useState } from "react";
import type { FullLesson } from "@/db/queries/lessons";
import { fold, plain } from "@/lib/text";
import { Rich, Word } from "../Rich";
import { SpeakButton, wordInfo } from "./shared";
import styles from "./lesson.module.css";

export function VocabTab({ vocab }: { vocab: FullLesson["vocab"] }) {
  const [q, setQ] = useState("");
  const query = fold(q.trim());
  const list = vocab.filter((v) => !query || fold([v.w, v.r, v.m, v.hv].join(" ")).includes(query));

  return (
    <>
      <div className={styles.ph}>
        <h2>{vocab.length} từ trong bài</h2>
        <input
          className="inp"
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Lọc từ, nghĩa, Hán Việt…"
          aria-label="Lọc từ vựng"
        />
      </div>
      <ul className={styles.words}>
        {list.map((v) => (
          <li key={v.id}>
            <SpeakButton text={v.r || v.w} label={`Phát âm ${v.w}`} />
            <div className={styles.vw} lang="ja">
              <Word w={v.w} r={v.r} />
            </div>
            <div>
              <p className={styles.vm}>{v.m}</p>
              <p className={styles.info}>{wordInfo(v)}</p>
            </div>
            {v.ex && (
              <>
                <div className={styles.vex}>
                  <p lang="ja" className={styles.exJa}>
                    <Rich text={v.ex} />
                  </p>
                  <p className={styles.info}>{v.exv}</p>
                </div>
                <SpeakButton text={plain(v.ex)} label={`Phát âm câu ví dụ của ${v.w}`} />
              </>
            )}
          </li>
        ))}
      </ul>
      {!list.length && <p className={styles.empty}>Không tìm thấy từ nào.</p>}
    </>
  );
}
