"use client";

import { useEffect, useRef } from "react";
import styles from "./Menu.module.css";

/**
 * Dropdown on <details>. Besides its own summary it closes on an outside click, Escape,
 * a followed link, or any control marked `data-close`.
 */
export function Menu({ label, icon, children }: { label: string; icon: React.ReactNode; children: React.ReactNode }) {
  const menu = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const el = menu.current;
      const target = e.target as Element;
      if (el?.open && (!el.contains(target) || target.closest("a, [data-close]"))) el.open = false;
    };
    const onKey = (e: KeyboardEvent) => {
      const el = menu.current;
      if (e.key !== "Escape" || !el?.open) return;
      el.open = false;
      el.querySelector("summary")?.focus();
    };
    document.addEventListener("click", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("click", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  return (
    <details className={styles.menu} ref={menu}>
      <summary aria-label={label} title={label}>
        {icon}
      </summary>
      <div className={styles.panel}>{children}</div>
    </details>
  );
}
