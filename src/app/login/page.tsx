import { Lora } from "next/font/google";
import { LoginCard } from "./login-card";
import { Scarf, WindAndLeaves } from "./scarf";
import styles from "./login.module.css";

// Warm serif for the headline only; supports Vietnamese.
const lora = Lora({ subsets: ["latin", "vietnamese"], style: ["normal", "italic"], variable: "--font-lora" });

export const metadata = { title: "Đăng nhập · Học tiếng Nhật theo bài" };

export default function LoginPage() {
  return (
    <main className={`${styles.page} ${lora.variable}`}>
      <WindAndLeaves />
      <div className={styles.cardWrap}>
        <Scarf />
        <section className={styles.card} aria-labelledby="login-title">
          <div className={styles.brand}>
            <i aria-hidden="true">日</i>
            <span>
              Học tiếng Nhật theo bài
              <small>Từ vựng · Kanji · Ngữ pháp · Luyện dịch</small>
            </span>
          </div>
          <h1 id="login-title">
            Trời trở gió rồi,
            <br />
            <em>vào học cho ấm nhé.</em>
          </h1>
          <p className={styles.ja} lang="ja">
            おかえりなさい
          </p>
          <LoginCard />
        </section>
      </div>
    </main>
  );
}
