import type { FullLesson } from "@/db/queries/lessons";
import { plain } from "@/lib/text";
import { Rich } from "../Rich";
import { SpeakButton } from "./shared";
import styles from "./lesson.module.css";

export function GrammarTab({ grammar }: { grammar: FullLesson["grammar"] }) {
  return (
    <>
      <div className={styles.ph}>
        <h2>Phân tích ngữ pháp · {grammar.length} mẫu</h2>
        <p>
          Mỗi thẻ gồm công thức kết hợp, ý nghĩa, câu ví dụ trích từ bài (phần ngữ pháp được tô đậm) và điểm cần phân
          biệt.
        </p>
      </div>
      {!grammar.length && <p className={styles.empty}>Bài này chưa có phần ngữ pháp.</p>}
      <div className={styles.gl}>
        {grammar.map((g, i) => (
          <article key={g.id} className={styles.gc}>
            <header>
              <b>{i + 1}</b>
              <h3 lang="ja">{g.p}</h3>
            </header>
            <div className={styles.gb}>
              {g.f && (
                <div>
                  <p className={styles.lab}>Công thức</p>
                  <div className={styles.fm} lang="ja">
                    {g.f}
                  </div>
                </div>
              )}
              <div>
                <p className={styles.lab}>Ý nghĩa &amp; sắc thái</p>
                <p>
                  <b>{g.m}</b> {g.n}
                </p>
              </div>
              {g.ex && (
                <div>
                  <p className={styles.lab}>Ví dụ trong bài</p>
                  <div className={styles.ex}>
                    <p lang="ja">
                      <Rich text={g.ex} /> <SpeakButton text={plain(g.ex)} small />
                    </p>
                    <p className={styles.exv}>{g.exv}</p>
                  </div>
                </div>
              )}
              {g.cf && (
                <div className={styles.cf}>
                  <p className={styles.lab}>Phân biệt / lưu ý</p>
                  <p>
                    <Rich text={g.cf} />
                  </p>
                </div>
              )}
            </div>
          </article>
        ))}
      </div>
    </>
  );
}
