import styles from "../../app.module.css";

/** The lesson editor uses the full width (no lesson list). */
export default function EditorLayout({ children }: { children: React.ReactNode }) {
  return <main className={styles.editorPage}>{children}</main>;
}
