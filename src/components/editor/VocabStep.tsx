"use client";

import { useState } from "react";
import { emptyVocab, type EVocab } from "@/lib/editor-model";
import { Rich } from "../Rich";
import { focusCell, move, SyntaxHint } from "./parts";
import styles from "./editor.module.css";

type Col = { key: keyof Omit<EVocab, "key" | "id">; label: string; req?: boolean; width: number; ja?: boolean; placeholder?: string };

const BASE_COLS: Col[] = [
  { key: "w", label: "Từ", req: true, width: 110, ja: true, placeholder: "連絡" },
  { key: "r", label: "Cách đọc", width: 110, ja: true, placeholder: "れんらく" },
  { key: "m", label: "Nghĩa", req: true, width: 150, placeholder: "liên lạc" },
  { key: "hv", label: "Hán Việt", width: 100, placeholder: "LIÊN LẠC" },
  { key: "pos", label: "Loại từ", width: 100, placeholder: "Danh từ" },
  { key: "lvl", label: "Cấp", width: 60, placeholder: "N3" },
  { key: "ex", label: "Câu ví dụ", width: 230, ja: true, placeholder: "明日{あした}[[連絡]]します。" },
  { key: "exv", label: "Nghĩa ví dụ", width: 190 },
];
const DISTRACTOR_COLS: Col[] = [
  { key: "dr", label: "Cách đọc sai", width: 150, ja: true, placeholder: "れんら, れいらく" },
  { key: "dk", label: "Kanji sai", width: 150, ja: true, placeholder: "連結, 練絡" },
];

export function VocabStep({
  rows,
  onChange,
  badRows,
}: {
  rows: EVocab[];
  onChange: (rows: EVocab[]) => void;
  badRows: Set<number>;
}) {
  const [showDistractors, setShowDistractors] = useState(() => rows.some((r) => r.dr || r.dk));
  const cols = showDistractors ? [...BASE_COLS, ...DISTRACTOR_COLS] : BASE_COLS;

  const set = (i: number, key: Col["key"], value: string) =>
    onChange(rows.map((r, j) => (j === i ? { ...r, [key]: value } : r)));

  const addRow = (focusCol: number) => {
    onChange([...rows, emptyVocab()]);
    focusCell("vocab", rows.length, focusCol);
  };

  /** Enter moves down like a spreadsheet; on the last row it adds a row. */
  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>, i: number, c: number) {
    if (e.key !== "Enter" || e.nativeEvent.isComposing) return; // IME: Enter confirms the kana
    e.preventDefault();
    if (i === rows.length - 1) addRow(c);
    else focusCell("vocab", i + 1, c);
  }

  /** Pasting several lines / tab-separated cells fills the table from this cell. */
  function onPaste(e: React.ClipboardEvent<HTMLInputElement>, i: number, c: number) {
    const text = e.clipboardData.getData("text/plain");
    if (!/[\t\n]/.test(text.trim())) return;
    e.preventDefault();
    const lines = text.replace(/\r/g, "").split("\n").filter((l) => l.trim());
    const next = [...rows];
    lines.forEach((line, k) => {
      const at = i + k;
      if (!next[at]) next[at] = emptyVocab();
      const row = { ...next[at] };
      line.split("\t").forEach((cell, n) => {
        const col = cols[c + n];
        if (col) row[col.key] = cell.trim();
      });
      next[at] = row;
    });
    onChange(next);
  }

  return (
    <section className={styles.card} aria-labelledby="vocab-title">
      <div className={styles.row}>
        <h2 id="vocab-title" style={{ marginRight: "auto" }}>
          Từ vựng <small className={styles.muted}>({rows.filter((r) => r.w || r.m).length} từ)</small>
        </h2>
        <label className={styles.row}>
          <input type="checkbox" checked={showDistractors} onChange={(e) => setShowDistractors(e.target.checked)} />
          <span className={styles.muted}>Phương án nhiễu cho quiz Kanji</span>
        </label>
      </div>
      <SyntaxHint />
      <p className={styles.hint}>
        Enter để xuống dòng (ở dòng cuối thì thêm dòng mới). Dán nhiều dòng từ Excel vào một ô để điền cả bảng.
        {showDistractors && " Phương án nhiễu: cách nhau bằng dấu phẩy; để trống thì quiz tự lấy từ các từ khác trong bài."}
      </p>
      <div className={styles.vscroll}>
        <table className={styles.vtable}>
          <thead>
            <tr>
              <th aria-label="Số thứ tự" />
              {cols.map((c) => (
                <th key={c.key} style={{ minWidth: c.width }}>
                  {c.label}
                  {c.req && <em style={{ color: "var(--pd)", fontStyle: "normal" }}> *</em>}
                </th>
              ))}
              <th aria-label="Thao tác" />
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.key} className={badRows.has(i) ? styles.badRow : ""}>
                <td className={styles.num}>{i + 1}</td>
                {cols.map((c, ci) => (
                  <td key={c.key}>
                    <input
                      className="inp"
                      value={r[c.key]}
                      lang={c.ja ? "ja" : undefined}
                      placeholder={i === 0 ? c.placeholder : undefined}
                      maxLength={c.key === "ex" || c.key === "exv" ? 500 : c.key === "m" ? 300 : 100}
                      aria-label={`${c.label} dòng ${i + 1}`}
                      aria-invalid={badRows.has(i) && c.req && !r[c.key].trim() ? true : undefined}
                      data-cell={`vocab-${i}-${ci}`}
                      onChange={(e) => set(i, c.key, e.target.value)}
                      onKeyDown={(e) => onKeyDown(e, i, ci)}
                      onPaste={(e) => onPaste(e, i, ci)}
                    />
                    {c.key === "ex" && /[{[]/.test(r.ex) && (
                      <div className={styles.cellPreview} lang="ja">
                        <Rich text={r.ex} />
                      </div>
                    )}
                  </td>
                ))}
                <td>
                  <div className={styles.rowTools}>
                    <button type="button" className={styles.mini} disabled={i === 0} onClick={() => onChange(move(rows, i, -1))} aria-label={`Đưa dòng ${i + 1} lên`}>
                      ↑
                    </button>
                    <button type="button" className={styles.mini} disabled={i === rows.length - 1} onClick={() => onChange(move(rows, i, 1))} aria-label={`Đưa dòng ${i + 1} xuống`}>
                      ↓
                    </button>
                    <button
                      type="button"
                      className={`${styles.mini} ${styles.del}`}
                      onClick={() => onChange(rows.length > 1 ? rows.filter((_, j) => j !== i) : [emptyVocab()])}
                      aria-label={`Xoá dòng ${i + 1}`}
                    >
                      ✕
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className={styles.row}>
        <button type="button" className="btn gh" onClick={() => addRow(0)}>
          + Thêm từ
        </button>
      </div>
    </section>
  );
}
