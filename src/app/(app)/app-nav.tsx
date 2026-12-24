"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";
import styles from "./app.module.css";

const KEY = "nn-nav-collapsed";
const EVENT = "nn-nav";
const subscribe = (cb: () => void) => {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
};

type Item = { href: string; label: string; /** Label in the phone bottom bar. */ short: string; icon: React.ReactNode; active: (path: string) => boolean };

const isEditor = (p: string) => p === "/lessons/new" || /^\/lessons\/[^/]+\/edit$/.test(p);

const ITEMS: Item[] = [
  {
    href: "/",
    label: "Bài học",
    short: "Bài học",
    active: (p) => p === "/" || (p.startsWith("/lessons") && !isEditor(p)),
    icon: (
      <path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5zm0 14a2 2 0 0 1 2-2h13M9 7h6" />
    ),
  },
  {
    href: "/listening",
    label: "Luyện nghe",
    short: "Nghe",
    active: (p) => p.startsWith("/listening"),
    icon: <path d="M4 14v-2a8 8 0 0 1 16 0v2M4 14h3v6H6a2 2 0 0 1-2-2v-4zm16 0h-3v6h1a2 2 0 0 0 2-2v-4z" />,
  },
  {
    href: "/lessons/new",
    label: "Thêm bài học",
    short: "Thêm bài",
    active: isEditor,
    icon: <path d="M12 5v14M5 12h14" />,
  },
  {
    href: "/account",
    label: "Tài khoản của tôi",
    short: "Tài khoản",
    active: (p) => p.startsWith("/account"),
    icon: <path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-7 8a7 7 0 0 1 14 0" />,
  },
];
const ADMIN: Item = {
  href: "/admin",
  label: "Quản lý tài khoản",
  short: "Quản lý",
  active: (p) => p.startsWith("/admin"),
  icon: <path d="M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zm-6 9a6 6 0 0 1 12 0m1-9a3 3 0 1 0 0-6m2 15h3a5 5 0 0 0-4-5" />,
};

/**
 * Left navigation between studying, adding a lesson and accounts: icons only until expanded (remembered
 * per browser). On phones it is a bar at the bottom of the screen.
 */
export function AppNav({ isAdmin }: { isAdmin: boolean }) {
  return <AppNavView isAdmin={isAdmin} path={usePathname()} />;
}

/**
 * Shown while the session streams in: same nav without the active item, so it does not
 * read the URL outside a Suspense boundary.
 */
export function AppNavPlaceholder() {
  return <AppNavView isAdmin={false} path="" />;
}

function AppNavView({ isAdmin, path }: { isAdmin: boolean; path: string }) {
  const collapsed = useSyncExternalStore(subscribe, () => localStorage.getItem(KEY) !== "0", () => true);
  const toggle = () => {
    localStorage.setItem(KEY, collapsed ? "0" : "1");
    window.dispatchEvent(new Event(EVENT));
  };
  const items = isAdmin ? [...ITEMS, ADMIN] : ITEMS;

  return (
    <nav className={`${styles.nav} ${collapsed ? styles.navCollapsed : ""}`} aria-label="Điều hướng chính">
      <button
        type="button"
        className={styles.navToggle}
        onClick={toggle}
        aria-expanded={!collapsed}
        aria-label={collapsed ? "Mở rộng thanh điều hướng" : "Thu gọn thanh điều hướng"}
        title={collapsed ? "Mở rộng" : "Thu gọn"}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d={collapsed ? "m9 6 6 6-6 6" : "m15 6-6 6 6 6"} />
        </svg>
      </button>
      {items.map((it) => {
        const on = it.active(path);
        return (
          <Link
            key={it.href}
            href={it.href}
            className={`${styles.navItem} ${on ? styles.navOn : ""}`}
            aria-current={on ? "page" : undefined}
            aria-label={it.label}
            data-study={it.href === "/" || undefined}
            title={collapsed ? it.label : undefined}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              {it.icon}
            </svg>
            {!collapsed && <span className={styles.long}>{it.label}</span>}
            <span className={styles.short}>{it.short}</span>
          </Link>
        );
      })}
    </nav>
  );
}
