import styles from "./login.module.css";

/** Knitted scarf draped over the top of the login card; its tail and fringe sway in the wind. */
export function Scarf() {
  const bandStripes = ["#9e2b35", "#c8553d", "#e0a53b", "#f4e4cc", "#9e2b35", "#c8553d", "#e0a53b", "#f4e4cc", "#9e2b35", "#c8553d", "#e0a53b", "#f4e4cc"];
  const tailStripes = ["#9e2b35", "#e0a53b", "#c8553d", "#f4e4cc", "#9e2b35"];
  return (
    <svg className={styles.scarf} viewBox="0 0 460 190" aria-hidden="true" focusable="false">
      <defs>
        {/* Rows of little "V" stitches give the knit texture. */}
        <pattern id="knit" width="8" height="7" patternUnits="userSpaceOnUse">
          <path d="M0 0 L4 6 L8 0" fill="none" stroke="rgb(60 20 20 / .18)" strokeWidth="1.2" />
        </pattern>
        <clipPath id="band">
          <path d="M-10 46 C 90 20, 200 58, 300 36 S 430 26, 470 40 L 470 82 C 420 70, 360 78, 300 80 S 90 64, -10 88 Z" />
        </clipPath>
        <clipPath id="tail">
          <path d="M300 60 C 318 100, 312 140, 322 176 L 368 168 C 356 132, 362 96, 346 58 Z" />
        </clipPath>
      </defs>

      <g clipPath="url(#band)">
        {bandStripes.map((c, i) => (
          <rect key={i} x={-10 + i * 40} y="0" width="40" height="100" fill={c} />
        ))}
        <rect x="-10" y="0" width="480" height="100" fill="url(#knit)" />
      </g>

      <g className={styles.tail}>
        <g clipPath="url(#tail)">
          {tailStripes.map((c, i) => (
            <rect key={i} x="290" y={56 + i * 25} width="90" height="25" fill={c} />
          ))}
          <rect x="290" y="50" width="90" height="140" fill="url(#knit)" />
        </g>
        <g className={styles.fringe} stroke="#9e2b35" strokeWidth="3" strokeLinecap="round">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <line key={i} x1={326 + i * 8} y1={175 - i * 1.4} x2={324 + i * 8} y2={189 - i * 1.4} />
          ))}
        </g>
      </g>
    </svg>
  );
}

/** Soft wind streaks and a few drifting leaves behind the card. Decorative only. */
export function WindAndLeaves() {
  return (
    <div className={styles.sky} aria-hidden="true">
      <svg className={styles.wind} viewBox="0 0 1200 800" preserveAspectRatio="none">
        <path d="M-50 180 C 200 120, 380 240, 620 170 S 1000 110, 1260 190" />
        <path d="M-50 420 C 260 360, 420 500, 700 430 S 1040 360, 1260 440" />
        <path d="M-50 650 C 220 600, 480 700, 760 640 S 1060 590, 1260 660" />
      </svg>
      {Array.from({ length: 9 }, (_, i) => (
        <span key={i} className={styles.leaf} style={{ "--i": i } as React.CSSProperties} />
      ))}
    </div>
  );
}
