import { Suspense } from "react";
import { listAccounts } from "@/db/queries/accounts";
import { requireAdmin } from "@/lib/session";
import { AccountManager } from "./account-manager";
import styles from "./admin.module.css";

export const metadata = { title: "Quản lý tài khoản · Học tiếng Nhật theo bài" };

export default function AdminPage() {
  return (
    <main className={styles.wrap}>
      <h1>Quản lý tài khoản</h1>
      <p className={styles.lead}>
        Tạo tài khoản rồi gửi tên đăng nhập và mật khẩu cho người dùng. Mỗi tài khoản có bài học và tiến độ riêng. Khoá
        tài khoản thì người đó bị đăng xuất ngay; bài học của họ vẫn được giữ lại.
      </p>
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
    <AccountManager
      meId={me.id}
      rows={rows.map((r) => ({
        ...r,
        lastSeen: r.lastSeen?.toISOString() ?? null,
        createdAt: r.createdAt.toISOString(),
      }))}
    />
  );
}
