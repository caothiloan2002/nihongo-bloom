import type { FullLesson } from "@/db/queries/lessons";
import { plain } from "@/lib/text";
import { Rich } from "../Rich";
import { SpeakButton } from "./shared";
import styles from "./lesson.module.css";

export function GrammarTab({ grammar }: { grammar: FullLesson["grammar"] }) {
  if (!grammar.length) return <p className={styles.empty}>Bài này chưa có phần ngữ pháp.</p>;
  return (
    <>
      <div className={styles.ph}>
        <h2>{grammar.length} mẫu ngữ pháp</h2>
      </div>
      <ol className={styles.items}>
        {grammar.map((g, i) => (
          <li key={g.id}>
            <b className="cell num" aria-hidden="true">
              {i + 1}
            </b>
            <div>
              <h3 lang="ja">{g.p}</h3>
              <dl>
                {g.f && (
                  <>
                    <dt>Công thức</dt>
                    <dd lang="ja" className={styles.fm}>
                      {g.f}
                    </dd>
                  </>
                )}
                <dt>Ý nghĩa</dt>
                <dd>
                  <b>{g.m}</b> {g.n}
                </dd>
                {g.ex && (
                  <>
                    <dt>Ví dụ</dt>
                    <dd className={styles.gex}>
                      <div>
                        <p lang="ja" className={styles.exJa}>
                          <Rich text={g.ex} />
                        </p>
                        <p className={styles.info}>{g.exv}</p>
                      </div>
                      <SpeakButton text={plain(g.ex)} label={`Phát âm ví dụ của ${g.p}`} />
                    </dd>
                  </>
                )}
                {g.cf && (
                  <>
                    <dt>Lưu ý</dt>
                    <dd>
                      <Rich text={g.cf} />
                    </dd>
                  </>
                )}
              </dl>
            </div>
          </li>
        ))}
      </ol>
    </>
  );
}
