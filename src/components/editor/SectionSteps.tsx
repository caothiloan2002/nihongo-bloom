"use client";

import { emptyGrammar, emptyQuiz, emptyTrans, type EGrammar, type EQuiz, type ETrans } from "@/lib/editor-model";
import { Field, ItemHead, move, SyntaxHint } from "./parts";
import styles from "./editor.module.css";

type ListProps<T> = { items: T[]; onChange: (items: T[]) => void; badRows: Set<number> };

function useList<T>({ items, onChange }: ListProps<T>) {
  return {
    set: (i: number, patch: Partial<T>) => onChange(items.map((x, j) => (j === i ? { ...x, ...patch } : x))),
    move: (i: number, dir: -1 | 1) => onChange(move(items, i, dir)),
    remove: (i: number) => onChange(items.filter((_, j) => j !== i)),
  };
}

function Empty({ text }: { text: string }) {
  return <p className={styles.muted}>{text} Phần này không bắt buộc.</p>;
}

/* ---------- Grammar ---------- */

export function GrammarStep(props: ListProps<EGrammar>) {
  const { items, onChange, badRows } = props;
  const list = useList(props);
  return (
    <section className={styles.card} aria-labelledby="grammar-title">
      <h2 id="grammar-title">Ngữ pháp</h2>
      <SyntaxHint />
      {!items.length && <Empty text="Chưa có mẫu ngữ pháp nào." />}
      <div className={styles.items}>
        {items.map((g, i) => (
          <div key={g.key} className={`${styles.item} ${badRows.has(i) ? styles.badItem : ""}`}>
            <ItemHead title={`Mẫu ${i + 1}`} index={i} count={items.length} onMove={(d) => list.move(i, d)} onRemove={() => list.remove(i)} />
            <div className={styles.fields}>
              <Field label="Mẫu ngữ pháp" required ja max={200} value={g.p} onChange={(p) => list.set(i, { p })} placeholder="〜ようにする" invalid={badRows.has(i) && !g.p.trim()} />
              <Field label="Công thức" ja max={300} value={g.f} onChange={(f) => list.set(i, { f })} placeholder="V(辞書形) + ようにする" />
              <Field label="Ý nghĩa" wide max={300} value={g.m} onChange={(m) => list.set(i, { m })} />
              <Field label="Sắc thái, lưu ý" wide multiline max={1000} value={g.n} onChange={(n) => list.set(i, { n })} />
              <Field label="Câu ví dụ" ja rich max={500} value={g.ex} onChange={(ex) => list.set(i, { ex })} />
              <Field label="Nghĩa ví dụ" max={500} value={g.exv} onChange={(exv) => list.set(i, { exv })} />
              <Field label="Phân biệt với mẫu dễ nhầm" wide multiline max={1000} value={g.cf} onChange={(cf) => list.set(i, { cf })} />
            </div>
          </div>
        ))}
      </div>
      <div className={styles.row}>
        <button type="button" className="btn gh" onClick={() => onChange([...items, emptyGrammar()])}>
          + Thêm mẫu ngữ pháp
        </button>
      </div>
    </section>
  );
}

/* ---------- Grammar quiz ---------- */

const BLANK = "（　）";

export function QuizStep(props: ListProps<EQuiz>) {
  const { items, onChange, badRows } = props;
  const list = useList(props);
  return (
    <section className={styles.card} aria-labelledby="gquiz-title">
      <h2 id="gquiz-title">Quiz ngữ pháp</h2>
      <p className={styles.hint}>
        Ghi chỗ trống bằng <code>{BLANK}</code>. Điền tối đa 4 lựa chọn và chọn nút tròn ở đáp án đúng.
      </p>
      {!items.length && <Empty text="Chưa có câu quiz nào." />}
      <div className={styles.items}>
        {items.map((q, i) => (
          <div key={q.key} className={`${styles.item} ${badRows.has(i) ? styles.badItem : ""}`}>
            <ItemHead title={`Câu ${i + 1}`} index={i} count={items.length} onMove={(d) => list.move(i, d)} onRemove={() => list.remove(i)} />
            <div className={styles.fields}>
              <Field label="Tình huống" wide max={200} value={q.ctx} onChange={(ctx) => list.set(i, { ctx })} placeholder="Có thể để trống" />
              <div className={`${styles.field} ${styles.wide}`}>
                <Field label="Câu hỏi" required ja rich max={300} value={q.q} onChange={(v) => list.set(i, { q: v })} invalid={badRows.has(i) && !q.q.trim()} />
                {!q.q.includes(BLANK) && (
                  <div>
                    <button type="button" className="btn gh" onClick={() => list.set(i, { q: q.q + BLANK })}>
                      Chèn chỗ trống {BLANK}
                    </button>
                  </div>
                )}
              </div>
              <fieldset className={`${styles.opts} ${styles.wide}`} style={{ border: 0, padding: 0, margin: 0 }}>
                <legend className={styles.hint} style={{ fontWeight: 700, marginBottom: 6 }}>
                  Lựa chọn (nút tròn = đáp án đúng)
                </legend>
                {q.o.map((opt, k) => (
                  <div key={k} className={`${styles.opt} ${q.a === k ? styles.right : ""}`}>
                    <input
                      type="radio"
                      name={`ans-${q.key}`}
                      checked={q.a === k}
                      onChange={() => list.set(i, { a: k })}
                      aria-label={`Lựa chọn ${k + 1} là đáp án đúng`}
                    />
                    <input
                      className="inp"
                      lang="ja"
                      maxLength={200}
                      value={opt}
                      placeholder={`Lựa chọn ${k + 1}`}
                      aria-label={`Lựa chọn ${k + 1}, câu ${i + 1}`}
                      onChange={(e) => {
                        const o = [...q.o] as EQuiz["o"];
                        o[k] = e.target.value;
                        list.set(i, { o });
                      }}
                    />
                  </div>
                ))}
              </fieldset>
              <Field label="Giải thích" wide multiline max={1000} value={q.ex} onChange={(ex) => list.set(i, { ex })} />
            </div>
          </div>
        ))}
      </div>
      <div className={styles.row}>
        <button type="button" className="btn gh" onClick={() => onChange([...items, emptyQuiz()])}>
          + Thêm câu quiz
        </button>
      </div>
    </section>
  );
}

/* ---------- Translation practice ---------- */

export function TransStep(props: ListProps<ETrans>) {
  const { items, onChange, badRows } = props;
  const list = useList(props);
  return (
    <section className={styles.card} aria-labelledby="trans-title">
      <h2 id="trans-title">Luyện dịch</h2>
      <SyntaxHint />
      {!items.length && <Empty text="Chưa có câu luyện dịch nào." />}
      <div className={styles.items}>
        {items.map((t, i) => (
          <div key={t.key} className={`${styles.item} ${badRows.has(i) ? styles.badItem : ""}`}>
            <ItemHead title={`Câu ${i + 1}`} index={i} count={items.length} onMove={(d) => list.move(i, d)} onRemove={() => list.remove(i)} />
            <div className={styles.fields}>
              <Field label="Câu tiếng Việt" required wide max={500} value={t.vi} onChange={(vi) => list.set(i, { vi })} invalid={badRows.has(i) && !t.vi.trim()} />
              <Field label="Đáp án tiếng Nhật" required wide ja rich max={500} value={t.ja} onChange={(ja) => list.set(i, { ja })} invalid={badRows.has(i) && !t.ja.trim()} />
              <div className={`${styles.field} ${styles.wide}`}>
                <span>Từ khoá cần dùng (để chấm gợi ý)</span>
                {t.keys.map((k, n) => (
                  <div key={n} className={styles.keyRow}>
                    <input
                      className="inp"
                      lang="ja"
                      maxLength={100}
                      value={k.k}
                      placeholder="ようにする"
                      aria-label={`Từ khoá ${n + 1}`}
                      onChange={(e) => list.set(i, { keys: t.keys.map((x, m) => (m === n ? { ...x, k: e.target.value } : x)) })}
                    />
                    <input
                      className="inp"
                      maxLength={300}
                      value={k.d}
                      placeholder="Giải thích ngắn"
                      aria-label={`Giải thích từ khoá ${n + 1}`}
                      onChange={(e) => list.set(i, { keys: t.keys.map((x, m) => (m === n ? { ...x, d: e.target.value } : x)) })}
                    />
                    <button
                      type="button"
                      className={`${styles.mini} ${styles.del}`}
                      onClick={() => list.set(i, { keys: t.keys.filter((_, m) => m !== n) })}
                      aria-label={`Xoá từ khoá ${n + 1}`}
                    >
                      ✕
                    </button>
                  </div>
                ))}
                <div>
                  <button type="button" className="btn gh" onClick={() => list.set(i, { keys: [...t.keys, { k: "", d: "" }] })}>
                    + Từ khoá
                  </button>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
      <div className={styles.row}>
        <button type="button" className="btn gh" onClick={() => onChange([...items, emptyTrans()])}>
          + Thêm câu luyện dịch
        </button>
      </div>
    </section>
  );
}
