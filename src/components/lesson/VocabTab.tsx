"use client";

import { useState } from "react";
import type { FullLesson } from "@/db/queries/lessons";
import { plain } from "@/lib/text";
import { Rich, Word } from "../Rich";
import { SpeakButton } from "./shared";
import styles from "./lesson.module.css";

export function VocabTab({ vocab }: { vocab: FullLesson["vocab"] }) {
  const [q, setQ] = useState("");
  const query = q.trim().toLowerCase();
  const list = vocab.filter((v) => !query || [v.w, v.r, v.m, v.hv].join(" ").toLowerCase().includes(query));

  return (
    <>
      <div className={styles.ph}>
        <h2>
          Tổng hợp từ vựng · <span lang="ja">{vocab.length}語</span>
        </h2>
        <div className={styles.vtools}>
          <input
            className="inp"
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Lọc từ, nghĩa, Hán Việt…"
            aria-label="Lọc từ vựng"
          />
        </div>
        <p>Từ có Kanji luôn kèm cách đọc. Câu ví dụ trích từ bài, từ vựng được tô đậm. Bấm biểu tượng loa để nghe phát âm.</p>
      </div>
      {list.length ? (
        <div className={styles.vgrid}>
          {list.map((v) => (
            <article key={v.id} className={styles.vc}>
              <div className={styles.vtop}>
                <span className={styles.vw} lang="ja">
                  <Word w={v.w} r={v.r} />
                </span>
                <SpeakButton text={v.r || v.w} label={`Phát âm ${v.w}`} />
              </div>
              <div className={styles.chips}>
                {v.pos && <span className="chip">{v.pos}</span>}
                {v.lvl && <span className="chip pk">{v.lvl}</span>}
                {v.hv && <span className="chip gy">{v.hv}</span>}
              </div>
              <p className={styles.vm}>{v.m}</p>
              {v.ex && (
                <div className={styles.ex}>
                  <p lang="ja">
                    <Rich text={v.ex} /> <SpeakButton text={plain(v.ex)} label="Phát âm câu ví dụ" small />
                  </p>
                  <p className={styles.exv}>{v.exv}</p>
                </div>
              )}
            </article>
          ))}
        </div>
      ) : (
        <p className={styles.empty}>Không tìm thấy từ nào.</p>
      )}
    </>
  );
}
