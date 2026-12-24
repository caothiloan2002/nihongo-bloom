import { notFound } from "next/navigation";
import { Suspense } from "react";
import page from "@/components/listening/listening.module.css";
import { ShadowView } from "@/components/listening/ShadowView";
import { getListening } from "@/db/queries/listening";
import { requireUser } from "@/lib/session";
import styles from "../../app.module.css";

export const metadata = { title: "Luyện nghe" };

export default function ListeningLessonPage({ params }: PageProps<"/listening/[id]">) {
  return (
    <div className={page.page}>
      <Suspense fallback={<p className={styles.empty}>Đang tải bài nghe…</p>}>
        <Lesson params={params} />
      </Suspense>
    </div>
  );
}

async function Lesson({ params }: Pick<PageProps<"/listening/[id]">, "params">) {
  const user = await requireUser();
  const { id } = await params;
  const lesson = await getListening(user.id, id);
  if (!lesson) notFound();
  return <ShadowView key={lesson.id} lesson={lesson} />;
}
