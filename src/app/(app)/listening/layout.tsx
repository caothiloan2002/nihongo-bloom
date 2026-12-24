import styles from "../app.module.css";

export default function ListeningLayout({ children }: { children: React.ReactNode }) {
  return <main className={styles.editorPage}>{children}</main>;
}
