import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ListeningEditor } from "@/components/listening/ListeningEditor";
import { getListening, getListeningDraft } from "@/db/queries/listening";
import { requireUser } from "@/lib/session";
import styles from "../../../app.module.css";

export const metadata = { title: "Sửa bài nghe" };

export default function EditListeningPage({ params }: PageProps<"/listening/[id]/edit">) {
  return (
    <Suspense fallback={<p className={styles.empty}>Đang mở trình soạn bài…</p>}>
      <EditListening params={params} />
    </Suspense>
  );
}

async function EditListening({ params }: Pick<PageProps<"/listening/[id]/edit">, "params">) {
  const user = await requireUser();
  const { id } = await params;
  const lesson = await getListening(user.id, id);
  if (!lesson?.mine) notFound();
  return <ListeningEditor key={lesson.id} lesson={lesson} draft={await getListeningDraft(user.id, lesson.id)} />;
}
