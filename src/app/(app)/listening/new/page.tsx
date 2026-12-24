import { Suspense } from "react";
import { ListeningEditor } from "@/components/listening/ListeningEditor";
import { getListeningDraft } from "@/db/queries/listening";
import { requireUser } from "@/lib/session";
import styles from "../../app.module.css";

export const metadata = { title: "Soạn bài nghe" };

export default function NewListeningPage() {
  return (
    <Suspense fallback={<p className={styles.empty}>Đang mở trình soạn bài…</p>}>
      <NewListening />
    </Suspense>
  );
}

async function NewListening() {
  const user = await requireUser();
  return <ListeningEditor lesson={null} draft={await getListeningDraft(user.id, null)} />;
}
