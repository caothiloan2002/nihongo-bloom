"use client";

import { Rich } from "../Rich";
import styles from "./editor.module.css";

/** Moves item i by dir (-1 up, +1 down). */
export function move<T>(list: T[], i: number, dir: -1 | 1): T[] {
  const j = i + dir;
  if (j < 0 || j >= list.length) return list;
  const next = [...list];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}

/** Focuses a table cell after React has rendered the row it lives in. */
export function focusCell(table: string, row: number, col: number) {
  requestAnimationFrame(() => {
    document.querySelector<HTMLInputElement>(`[data-cell="${table}-${row}-${col}"]`)?.focus();
  });
}

export function SyntaxHint() {
  return (
    <p className={styles.hint}>
      Gõ <code>漢字{"{かんじ}"}</code> để có furigana, <code>[[từ khoá]]</code> để tô đậm từ đang học.
    </p>
  );
}

type FieldProps = {
  label: string;
  value: string;
  onChange: (v: string) => void;
  required?: boolean;
  multiline?: boolean;
  ja?: boolean;
  /** Show a live furigana / highlight preview under the input. */
  rich?: boolean;
  wide?: boolean;
  max: number;
  placeholder?: string;
  invalid?: boolean;
};

/** Labelled input or textarea, with an optional live preview of lesson markup. */
export function Field({ label, value, onChange, required, multiline, ja, rich, wide, max, placeholder, invalid }: FieldProps) {
  const common = {
    className: "inp",
    value,
    maxLength: max,
    placeholder,
    lang: ja ? "ja" : undefined,
    "aria-invalid": invalid || undefined,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onChange(e.target.value),
  };
  return (
    <label className={`${styles.field} ${wide ? styles.wide : ""}`}>
      <span>
        {label}
        {required && <em> *</em>}
      </span>
      {multiline ? <textarea {...common} /> : <input {...common} />}
      {rich && /[{[]/.test(value) && (
        <div className={styles.preview} lang="ja">
          <Rich text={value} />
        </div>
      )}
    </label>
  );
}

/** Header of a grammar / quiz / translation card: title plus up, down and delete. */
export function ItemHead({
  title,
  index,
  count,
  onMove,
  onRemove,
}: {
  title: string;
  index: number;
  count: number;
  onMove: (dir: -1 | 1) => void;
  onRemove: () => void;
}) {
  return (
    <div className={styles.itemHead}>
      <b>{title}</b>
      <button type="button" className={styles.mini} disabled={index === 0} onClick={() => onMove(-1)} aria-label={`Đưa ${title} lên`}>
        ↑
      </button>
      <button type="button" className={styles.mini} disabled={index === count - 1} onClick={() => onMove(1)} aria-label={`Đưa ${title} xuống`}>
        ↓
      </button>
      <button type="button" className={`${styles.mini} ${styles.del}`} onClick={onRemove} aria-label={`Xoá ${title}`}>
        ✕
      </button>
    </div>
  );
}
