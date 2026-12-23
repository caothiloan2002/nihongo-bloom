import styles from "./Cells.module.css";

/**
 * A word written in kanji practice squares, one character each. A note in brackets goes under
 * the squares; words too long for squares are shown as plain large text.
 */
export function Cells({ text, max }: { text: string; max?: number }) {
  const main = text.split(/[(（]/)[0].trim();
  const chars = [...main];
  if (!chars.length || chars.length > 6)
    return (
      <span className={styles.long} lang="ja">
        {text}
      </span>
    );
  const rest = text.trim().slice(main.length);
  return (
    <span className={styles.wrap} lang="ja">
      <span className="sr-only">{text}</span>
      <span className={styles.row} aria-hidden="true" style={{ "--n": chars.length, "--max": max && `${max}px` } as React.CSSProperties}>
        {chars.map((c, i) => (
          <i key={i} className="cell">
            {c}
          </i>
        ))}
      </span>
      {rest && (
        <span className={styles.rest} aria-hidden="true">
          {rest}
        </span>
      )}
    </span>
  );
}
