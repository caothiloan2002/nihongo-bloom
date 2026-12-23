import { Suspense } from "react";
import { listAccounts } from "@/db/queries/accounts";
import { requireAdmin } from "@/lib/session";
import { AccountManager } from "./account-manager";
import styles from "./admin.module.css";

export default function AdminPage() {
  return (
    // Everything, headings included, renders only after requireAdmin(), so the static
    // shell does not reveal to non-admins that this page exists.
    <main className={styles.wrap}>
      <Suspense fallback={<p className={styles.muted}>Đang tải…</p>}>
        <Accounts />
      </Suspense>
    </main>
  );
}

async function Accounts() {
  const me = await requireAdmin();
  const rows = await listAccounts();
  return (
    <>
      <h1>Quản lý tài khoản</h1>
      <p className={styles.lead}>
        Tạo tài khoản rồi gửi tên đăng nhập và mật khẩu cho người dùng. Mỗi tài khoản có bài học và tiến độ riêng. Khoá
        tài khoản thì người đó bị đăng xuất ngay và không đăng nhập được trong 1 tiếng, sau đó tự mở lại.
      </p>
      <AccountManager
        meId={me.id}
        rows={rows.map((r) => ({
          ...r,
          lockedUntil: r.lockedUntil?.toISOString() ?? null,
          lastLoginAt: r.lastLoginAt?.toISOString() ?? null,
          createdAt: r.createdAt.toISOString(),
        }))}
      />
    </>
  );
}
