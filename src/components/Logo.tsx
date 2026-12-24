import styles from "./Logo.module.css";

/** One sakura petal pointing up from the centre of the flower. */
const PETAL = "M0-3C-5-6-10.5-12-10.5-19C-10.5-24-7-27.5-3.5-27.5L0-23.5 3.5-27.5C7-27.5 10.5-24 10.5-19C10.5-12 5-6 0-3Z";

const Blossom = (props: React.SVGProps<SVGGElement>) => (
  <g {...props}>
    {[0, 72, 144, 216, 288].map((a) => (
      <path key={a} d={PETAL} transform={`rotate(${a})`} />
    ))}
  </g>
);

/**
 * The brand: a sakura with 日 at its heart, blooming out of a kanji practice square, and the name with a bud
 * on the "i" that opens into the two "o"s. Colours come from the page's tokens (the sign-in page sets its own).
 * The mark is also src/app/icon.svg; change both together (favicon.ico and apple-icon.png are drawn from it).
 */
export function Logo() {
  return (
    <>
      <svg className={styles.mark} viewBox="0 0 64 64" aria-hidden="true">
        <rect x="2" y="12" width="50" height="50" rx="9" fill="var(--card)" stroke="var(--p)" strokeWidth="3.5" />
        <g transform="translate(35 31)">
          <Blossom fill="var(--card)" stroke="var(--card)" strokeWidth="5" strokeLinejoin="round" />
          <Blossom fill="var(--p)" />
          <path d="M-6.5-9h13V9h-13zM-6.5 0h13" fill="var(--card)" stroke="var(--ink)" strokeWidth="2.8" strokeLinejoin="round" />
        </g>
      </svg>
      <span className="sr-only">Nihongo Bloom</span>
      <span className={styles.name} aria-hidden="true">
        N
        <span className={styles.i}>
          ı
          <svg viewBox="-11 -28 22 26">
            <path d={PETAL} fill="var(--p)" />
          </svg>
        </span>
        hongo{" "}
        <b>
          Bl
          <svg className={styles.o} viewBox="-28 -28 56 56">
            <Blossom fill="var(--p)" />
          </svg>
          <svg className={styles.o} viewBox="-28 -28 56 56">
            <Blossom fill="var(--b)" transform="rotate(36)" />
          </svg>
          m
        </b>
      </span>
    </>
  );
}
