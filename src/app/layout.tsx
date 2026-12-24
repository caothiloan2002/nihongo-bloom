import type { Metadata } from "next";
import { M_PLUS_Rounded_1c, Noto_Sans_JP, Nunito } from "next/font/google";
import "./globals.css";

const nunito = Nunito({ subsets: ["latin", "vietnamese"], variable: "--font-nunito" });
// Japanese glyphs are not in a selectable subset, so these load on demand instead of preloading.
const rounded = M_PLUS_Rounded_1c({
  weight: ["400", "500", "700", "800"],
  subsets: ["latin"],
  variable: "--font-rounded",
  preload: false,
});
const notoJp = Noto_Sans_JP({ subsets: ["latin"], variable: "--font-noto-jp", preload: false });

export const metadata: Metadata = {
  title: { default: "Nihongo Bloom", template: "%s · Nihongo Bloom" },
  description: "Học tiếng Nhật theo bài: từ vựng · Kanji · Ngữ pháp · Luyện dịch",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="vi" className={`${nunito.variable} ${rounded.variable} ${notoJp.variable}`}>
      <body>{children}</body>
    </html>
  );
}
