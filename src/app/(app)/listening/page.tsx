import { Suspense } from "react";
import { ListeningList } from "@/components/listening/ListeningList";
import page from "@/components/listening/listening.module.css";
import { listListening } from "@/db/queries/listening";
import { requireUser } from "@/lib/session";
import styles from "../app.module.css";

export const metadata = { title: "Luyện nghe" };

export default function ListeningPage() {
  return (
    <div className={page.page}>
      <Suspense fallback={<p className={styles.empty}>Đang tải danh sách bài nghe…</p>}>
        <List />
      </Suspense>
    </div>
  );
}

async function List() {
  const user = await requireUser();
  return <ListeningList lessons={await listListening(user.id)} />;
}
