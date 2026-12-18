import Link from "next/link";
import { Suspense } from "react";
import { requireUser } from "@/lib/session";
import { AppNav, AppNavPlaceholder } from "./app-nav";
import { UserMenu } from "./user-menu";
import styles from "./app.module.css";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header className={styles.top}>
        <Link href="/" className={styles.logo}>
          <i aria-hidden="true">日</i>
          <div>
            Học tiếng Nhật theo bài
            <small>Từ vựng · Kanji · Ngữ pháp · Luyện dịch</small>
          </div>
        </Link>
        {/* The session is read at request time, so it streams in behind this boundary. */}
        <Suspense fallback={<span className={styles.avatarSkeleton} aria-hidden="true" />}>
          <CurrentUser />
        </Suspense>
      </header>
      <div className={styles.shell}>
        {/* Until the session is known, show the nav without the admin entry. */}
        <Suspense fallback={<AppNavPlaceholder />}>
          <Nav />
        </Suspense>
        <div className={styles.content}>{children}</div>
      </div>
    </>
  );
}

async function CurrentUser() {
  const user = await requireUser();
  return <UserMenu name={user.name} username={user.username} isAdmin={user.role === "admin"} />;
}

async function Nav() {
  const user = await requireUser();
  return <AppNav isAdmin={user.role === "admin"} />;
}
