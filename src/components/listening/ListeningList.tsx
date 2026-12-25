"use client";

import Link from "next/link";
import { useState } from "react";
import type { ListeningRow } from "@/db/queries/listening";
import { formatTime } from "@/lib/listening";
import { fold } from "@/lib/text";
import styles from "./listening.module.css";

export function ListeningList({ lessons }: { lessons: ListeningRow[] }) {
  const [query, setQuery] = useState("");
  if (!lessons.length)
    return (
      <div className={styles.none}>
        <p>Chưa có bài nghe nào.</p>
        <Link className="btn bl" href="/listening/new">
          Soạn bài nghe
        </Link>
      </div>
    );
  const q = fold(query.trim());
  const shown = lessons.filter((l) => fold(`${l.no} ${l.title} ${l.titleJa}`).includes(q));
  return (
    <>
      <div className={styles.head}>
        <h1>Luyện nghe</h1>
        <Link className="btn bl" href="/listening/new">
          Soạn bài nghe
        </Link>
      </div>
      {lessons.length >= 9 && (
        <input className="inp" type="search" aria-label="Tìm bài nghe" placeholder="Tìm bài nghe" value={query} onChange={(e) => setQuery(e.target.value)} />
      )}
      {shown.length ? (
        <ul className={styles.list}>
          {shown.map((l) => (
            <li key={l.id}>
              <Link href={`/listening/${l.id}`}>
                <span className="cell num">{l.no}</span>
                <span className={styles.name}>
                  <b>{l.title}</b>
                  {l.titleJa && <span lang="ja">{l.titleJa}</span>}
                  {!l.mine && <small className={styles.mute}>{l.author} soạn</small>}
                </span>
                <span className={styles.meta}>
                  {l.level}
                  <span className={styles.length}>{formatTime(l.durationMs, false)}</span>
                  <span>
                    Đã luyện {l.practised}/{l.sentences} câu
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className={styles.mute}>Không có bài nào khớp.</p>
      )}
    </>
  );
}
