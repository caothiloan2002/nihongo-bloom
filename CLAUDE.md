# CLAUDE.md — Nihongo Bloom

Hướng dẫn cho Claude Code (và người phát triển) khi làm việc trong repo này. Đọc hết file trước khi sửa code.

@AGENTS.md

Next.js 16.5 khác nhiều so với dữ liệu huấn luyện: trước khi dùng một API của Next, đọc tài liệu đi kèm trong `node_modules/next/dist/docs/`.

## 1. Mục tiêu

Chuyển bản prototype một file [Học tiếng Nhật theo bài.html](Học%20tiếng%20Nhật%20theo%20bài.html) thành web app **Next.js** chạy trên **Vercel (gói Hobby/free)** cho **người dùng cá nhân**:

- Đăng nhập bằng **tên đăng nhập + mật khẩu**. Không có Google/OAuth, không có form tự đăng ký.
- **Admin tạo tài khoản** ở trang `/admin`: tạo tài khoản (tên đăng nhập, tên hiển thị, mật khẩu, quyền), đặt lại mật khẩu, đổi quyền Thành viên ↔ Admin, khoá/mở khoá (khoá tự hết sau 1 tiếng). Admin gốc khai báo trong env `ADMIN_USERNAME` + `ADMIN_PASSWORD`, tự được tạo ở lần đăng nhập đầu tiên.
- Mỗi người tự đổi mật khẩu ở `/account`.
- **Mỗi tài khoản có bài học và tiến độ riêng**. Admin có thể **chia sẻ** từng bài của mình cho từng tài khoản theo tên đăng nhập (bảng `lesson_shares`): người nhận học với tiến độ riêng, chỉ chủ bài sửa/xoá được. Ai được vào cũng được thêm/sửa/xoá bài của chính mình. Riêng **bài nghe** luôn tự chia sẻ cho **mọi** tài khoản (không có nút chia sẻ).
- **Màn chính** theo trải nghiệm của file HTML: danh sách bài (thụt vào được) + 6 tab (Từ vựng, Flashcard, Quiz Kanji, Ngữ pháp, Quiz ngữ pháp, Luyện dịch).
- **Màn thêm/sửa bài** dễ dùng hơn so với ô "dán JSON" hiện tại (xem mục 7).
- Dữ liệu (bài học + tiến độ) lưu trong **SQLite** thay vì localStorage.
- Deploy chỉ bằng cách **import repo GitHub vào Vercel** + điền biến môi trường. Không cần server riêng.

File HTML gốc là **nguồn tham chiếu về giao diện, dữ liệu mẫu và hành vi**. Không xoá nó; khi port, đối chiếu từng tab với file này.

Mục **Luyện nghe** (nghe, shadowing, kể lại có AI góp ý) đang làm theo từng mốc, được đặc tả ở [docs/SRS-luyen-nghe.md](docs/SRS-luyen-nghe.md). Đọc file đó trước khi làm bất kỳ phần nào của chức năng này.

## 2. Ràng buộc quan trọng: SQLite trên Vercel

Vercel Functions **không có ổ đĩa lưu bền**: file ghi vào disk sẽ mất sau mỗi lần function khởi động lại. Vì vậy:

| Môi trường | Database | Cấu hình |
|---|---|---|
| Local (`npm run dev`) | File SQLite trên disk: `./data/nihongo.db` | `DATABASE_URL=file:./data/nihongo.db` |
| Vercel (production/preview) | **Turso** (libSQL, tương thích SQLite, có gói free) | `DATABASE_URL=libsql://<db>.turso.io` + `DATABASE_AUTH_TOKEN` |

- Dùng **một** client duy nhất là `@libsql/client` + **Drizzle ORM** (dialect `turso`/`sqlite`). Cùng schema, cùng migration cho cả hai môi trường; chỉ khác biến môi trường.
- **Không** dùng `better-sqlite3` hay ghi file vào `/tmp` trên Vercel.
- Chỉ dùng tính năng SQL mà cả SQLite và libSQL đều hỗ trợ. JSON lưu dạng `TEXT`, parse bằng Zod khi đọc.
- Có tính năng **Sao lưu**: tải toàn bộ bài học ra JSON (và nhập lại được), để không phụ thuộc vào nhà cung cấp DB. Turso hiện đang sáp nhập vào Supabase, nên giữ code DB tách bạch trong `src/db/` để có thể đổi sang Postgres nếu cần.
- Gói free của Turso (khoảng 5 GB, hàng trăm triệu lượt đọc mỗi tháng) dư sức cho một người dùng. Đừng tối ưu sớm.

## 3. Tech stack

- **Next.js 16** (App Router, React Server Components, Server Actions), **TypeScript strict**.
  - Next 16 đổi `middleware.ts` → **`proxy.ts`**. Dùng `proxy.ts`.
  - Bật **`cacheComponents`**: mọi thứ đọc request (session, `headers()`, `searchParams`) hoặc truy vấn DB không cache phải nằm **bên trong `<Suspense>`**, nếu không build sẽ lỗi. Layout không được `await` session ở cấp cao nhất; tách thành component con trong Suspense (xem `src/app/(app)/layout.tsx`). Tài liệu: `node_modules/next/dist/docs/app/guides/authentication-with-cache-components.md`.
- **Better Auth** (plugin `username`, adapter Drizzle). Auth.js đã nhập vào Better Auth; không dùng `next-auth` cho code mới.
- **Drizzle ORM** + `drizzle-kit` cho schema và migration; **@libsql/client**.
- **Zod** để kiểm tra mọi input (form, JSON nhập, file nhập).
- CSS: giữ design token của file HTML (biến CSS `--b`, `--p`, `--bg`…, `light-dark()`), viết bằng **CSS Modules** + một `globals.css` chứa token. Không thêm Tailwind/UI kit trừ khi có lý do rõ ràng.
- Font: `next/font/google` cho Nunito, M PLUS Rounded 1c, Noto Sans JP (không nhúng link Google Fonts thủ công).
- Phát âm: Web Speech API ở client (giống bản HTML), không cần backend.
- Package manager: **npm**. Node 20+. Script chạy ngoài Next (`scripts/*.ts`) dùng `tsx --conditions=react-server` để import được các module có `server-only`.

## 4. Cấu trúc thư mục (mục tiêu)

```
src/
  app/
    login/                          # Trang đăng nhập "Chiếc khăn gió ấm" (ngoài group (app), không có header)
    (app)/layout.tsx                # Header + thanh điều hướng trái thu gọn được (app-nav.tsx: Bài học, Thêm bài học, Tài khoản, Quản lý tài khoản)
    (app)/page.tsx                  # Chuyển hướng đến bài đang học gần nhất (mặc định là màn học)
    (app)/lessons/(study)/layout.tsx       # Danh sách bài bên trái + bài học
    (app)/lessons/(study)/[id]/page.tsx    # Màn chính: header bài + 6 tab (?tab=vocab|flash|kquiz|grammar|gquiz|trans)
    (app)/lessons/(editor)/layout.tsx      # Trình soạn bài: full chiều rộng, không có danh sách bài
    (app)/lessons/(editor)/new/page.tsx    # Màn thêm bài (mục 7.2)
    (app)/lessons/(editor)/[id]/edit/page.tsx
    (app)/lessons/actions.ts               # Lưu bài, lưu/bỏ nháp
    (app)/listening/                # Luyện nghe: danh sách, [id] (màn học), new, [id]/edit, actions.ts
    (app)/admin/                    # Quản lý tài khoản (chỉ admin; người khác nhận 404)
    (app)/account/                  # Đổi mật khẩu của chính mình
    (app)/settings/page.tsx         # Sao lưu/khôi phục
    api/auth/[...all]/route.ts      # Handler của Better Auth
  components/
    lesson/                         # LessonView (đầu bài + tab), Sidebar, Quiz, mỗi tab một file *Tab.tsx
    editor/                         # Các bước của màn thêm bài; useAutosave (tự lưu nháp) dùng chung với màn soạn bài nghe
    listening/                      # YouTubePlayer (phát từng câu), ShadowView (màn học), ListeningEditor, ListeningList
    Menu.tsx, Cells.tsx              # Dùng chung: menu thả xuống, ô tập viết kanji
    Furigana.tsx                    # Render "漢字{かんじ}" và "[[...]]" thành <ruby>/<mark> bằng React (không dùng HTML string)
  db/
    client.ts                       # import "server-only"; tạo libsql client từ env
    schema.ts                       # Bảng app + bảng của Better Auth
    queries/                        # Hàm đọc/ghi theo từng domain, luôn nhận userId
  lib/
    auth.ts                         # Cấu hình Better Auth (server)
    auth-client.ts                  # Client của Better Auth
    session.ts                      # requireUser(): lấy session, redirect /login nếu thiếu
    lesson-schema.ts                # Zod schema cho bài học (nguồn chuẩn duy nhất của định dạng JSON)
    import/                         # Parser: JSON, TSV/CSV
    listening-schema.ts             # Zod schema của bài nghe và bản nháp
    listening.ts                    # Đọc link YouTube, bản chép lời, tính mốc giờ (hàm thuần, có test)
  proxy.ts                          # Chặn sớm route chưa đăng nhập (chỉ là lớp 1, xem mục 6)
drizzle/                            # File migration sinh ra; commit vào git
scripts/seed.ts                     # Thêm lại bài mẫu cho một tài khoản (theo username)
scripts/set-password.ts             # Cứu hộ: đặt lại mật khẩu + mở khoá một tài khoản
scripts/seed-data/lesson-01.json    # Bài mẫu "Hình ảnh của màu sắc" trích từ file HTML gốc
data/                               # SQLite local; đã nằm trong .gitignore
```

## 5. Mô hình dữ liệu

Định dạng bài học **giữ tương thích với JSON của file HTML** (`title, titleJa, no, level, topic, source, vocab[], grammar[], gquiz[], trans[]`), để JSON cũ và prompt cũ vẫn nhập được. `src/lib/lesson-schema.ts` là định nghĩa chuẩn; DB, form và parser đều dựa vào nó.

Bảng (đơn vị là bài học; các bảng con lưu theo thứ tự `pos`):

- `lessons`: `id`, `user_id`, `no`, `title`, `title_ja`, `level` (N5–N1), `topic`, `source`, `created_at`, `updated_at`
- `lesson_shares`: `user_id` (người nhận), `lesson_id`
- `vocab`: `id`, `lesson_id`, `pos`, `w`, `r`, `part_of_speech`, `m`, `hv`, `lvl`, `ex`, `exv`, `distractors_reading` (JSON), `distractors_kanji` (JSON)
- `grammar`: `id`, `lesson_id`, `pos`, `p`, `f`, `m`, `n`, `ex`, `exv`, `cf`
- `grammar_quiz`: `id`, `lesson_id`, `pos`, `ctx`, `q`, `options` (JSON, 4 phần tử), `answer` (index), `explain`
- `translations`: `id`, `lesson_id`, `pos`, `vi`, `ja`, `keys` (JSON `[{k,d}]`)
- `lesson_progress`: `user_id`, `lesson_id`, `status` (`new|doing|done`), `kanji_best`, `grammar_best`, `last_tab`, `updated_at`
- `vocab_progress`: `user_id`, `vocab_id`, `state` (`known|review`), `updated_at`
- `translation_progress`: `user_id`, `translation_id`, `answer`, `checked_at`
- `lesson_drafts`: `user_id`, `id`, `data` (JSON), `updated_at`; bản nháp tự lưu của màn thêm bài
- `listening_lessons`, `listening_sentences` (mốc `start_ms`/`end_ms` trên video YouTube), `listening_sentence_progress` (có dòng = đã nghe hết câu), `listening_drafts`. Các bảng còn lại của SRS thêm khi làm tới mốc đó.
- Các bảng `user`, `session`, `account`, `verification` do Better Auth sinh (`npx @better-auth/cli generate`).

Quy tắc:
- Mọi bảng dữ liệu người dùng có `user_id`; **mọi query đều lọc theo `user_id` của session**, kể cả khi app chỉ có một người dùng. Đọc bài và ghi tiến độ dùng `visibleTo(userId)` (bài của mình + bài được chia sẻ cho mình); sửa/xoá/chia sẻ luôn kiểm tra `lessons.user_id`. Ngoại lệ có chủ đích: bài nghe ai đăng nhập cũng đọc và ghi tiến độ của mình được; sửa/xoá/nháp vẫn chỉ chủ bài (`mine()` trong `src/db/queries/listening.ts`). Hạ quyền admin thì ngừng chia sẻ các bài của họ.
- Xoá bài thì cascade xuống bảng con và bảng tiến độ.
- Đổi schema thì chạy `npm run db:generate`, commit file trong `drizzle/`, **không sửa migration đã commit**.
- Tiến độ trước đây nằm trong localStorage (`nn-prog`, `nn-local`). Trang Settings có nút "Nhập từ trình duyệt" đọc các key này một lần và ghi vào DB.

## 6. Bảo mật (bắt buộc)

App cá nhân nhưng có URL public, nên coi như mọi request đều có thể đến từ người lạ.

**Xác thực và phân quyền**
- Chỉ đăng nhập bằng tên đăng nhập + mật khẩu (plugin `username` của Better Auth, route `/sign-in/username`). Không có OAuth.
  - Tài khoản chỉ do admin tạo (`createAccount` trong `src/db/queries/accounts.ts`). Bảng `user` có thêm cột `role` (`admin|member`), `locked_until` và `last_login_at` (cột `disabled` không còn dùng). Better Auth bắt buộc có email, nên mỗi tài khoản mang email giả `<username>@users.invalid` (không bao giờ gửi mail).
  - `emailAndPassword.disableSignUp = true`; `disabledPaths` tắt sign-up, sign-in bằng email/social, đổi/quên/đặt mật khẩu, `update-user` (để không ai tự đổi username), `delete-user`, `is-username-available` và các endpoint không dùng. Giữ nguyên danh sách này khi sửa `src/lib/auth.ts`.
  - Username: `[a-z0-9_.]`, 3–30 ký tự. Mật khẩu 8–128 ký tự, hash scrypt (`hashPassword` của Better Auth). Quy tắc nằm ở `src/lib/accounts.ts` (có test).
  - Đổi mật khẩu ở `/account` phải nhập mật khẩu hiện tại và đăng xuất các phiên khác. Admin đặt lại mật khẩu thì đăng xuất mọi phiên của người đó.
  - Rate limit lưu trong DB (bảng `rate_limit`, vì bộ nhớ serverless không dùng chung): `/sign-in/username` tối đa 10 lần **sai** mỗi 15 phút cho mỗi IP (đăng nhập đúng được hoàn lại lượt trong `session.create.after`).
- Admin gốc: env `ADMIN_USERNAME` + `ADMIN_PASSWORD` (≥ 8 ký tự). Nếu username đó chưa có trong DB, hook `hooks.before` của `/sign-in/username` tự tạo (`ensureBootstrapAdmin`). Sau đó mật khẩu nằm trong DB; đổi env không đổi mật khẩu. Admin gốc không sửa/khoá/hạ quyền được từ UI. Quên mật khẩu thì chạy `npm run user:password -- <username>`.
- Khoá tài khoản kéo dài 1 tiếng (`LOCK_MS`, cột `locked_until`) rồi tự mở. Hook `session.create.before` từ chối đăng nhập (403), `setDisabled` xoá mọi session, và `getCurrentUser()` kiểm tra khoá ở **mỗi request**, nên có hiệu lực ngay. Dữ liệu của họ được giữ lại.
- `requireAdmin()` trả **404** (không phải 403) cho người không phải admin, để không lộ trang tồn tại. Mọi chữ trên trang `/admin` (cả tiêu đề) nằm sau `requireAdmin()` trong Suspense, không nằm trong static shell. Server Actions ở `/admin` tự gọi `requireAdmin()`; admin không thể tự khoá hoặc hạ quyền chính mình.
- `proxy.ts` chỉ là lớp chặn đầu tiên (kiểm tra cookie, redirect `/login`). Không redirect `/login` → `/` ở đây: cookie còn mà phiên đã mất sẽ gây vòng lặp vô hạn; trang login tự chuyển hướng khi phiên thật sự hợp lệ. **Mỗi** Server Component, Server Action và Route Handler đọc/ghi dữ liệu phải tự gọi `requireUser()`. Không bao giờ chỉ dựa vào proxy.
- Không nhận `userId` từ client; luôn lấy từ session ở server.
- Đăng xuất phải xoá session trong DB.

**Input và output**
- Mọi Server Action parse input bằng Zod trước khi dùng. Giới hạn kích thước: JSON/TSV nhập tối đa ~1 MB, chuỗi có `max()` hợp lý.
- Chỉ truy vấn qua Drizzle (tham số hoá); không ghép chuỗi SQL.
- **Không dùng `dangerouslySetInnerHTML`.** Furigana `漢字{かんじ}` và tô đậm `[[...]]` được parse thành React element trong `Furigana.tsx`. Bản HTML dùng `innerHTML` + `esc()`; khi port, bỏ cách đó.
- Chỉ ID dạng chuỗi ngẫu nhiên (`crypto.randomUUID()`), không lấy ID từ JSON người dùng nhập.

**Secrets và header**
- Secrets chỉ nằm trong env của Vercel/`.env.local`; không bao giờ dùng tiền tố `NEXT_PUBLIC_` cho chúng. `src/db/*` và `src/lib/auth.ts` import `"server-only"`.
- `next.config.ts` đặt header: `Content-Security-Policy` (không `unsafe-eval`; font tự host qua `next/font`, không cần domain ngoài), `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY` (hoặc `frame-ancestors 'none'`), `Permissions-Policy` tắt camera/mic/geolocation.
- Cookie session: `httpOnly`, `secure`, `sameSite=lax` (mặc định của Better Auth; không tắt).
- Server Actions đã có kiểm tra Origin của Next. Không tắt nó và không mở `serverActions.allowedOrigins` rộng.
- Không log mật khẩu, token hay nội dung session.

**Quy trình**
- Trước khi merge mỗi thay đổi về auth, DB, Server Action hoặc import, chạy skill **`/security-review`** và xử lý các phát hiện.
- `npm audit --omit=dev` không có lỗ hổng mức high/critical trước khi release.

## 7. Thiết kế màn hình

### 7.1 Màn chính
Màu, font, chữ tiếng Việt và hành vi lấy từ bản HTML; bố cục và hình khối theo bản thiết kế lại 12/2026:

**Ngôn ngữ hình ảnh** (giữ nhất quán khi thêm màn mới)
- Dấu ấn riêng là **ô vở tập viết kanji** (`.cell` trong `globals.css`, `Cells.tsx` cho cả từ): chữ đầu của bài, mặt trước flashcard, câu hỏi quiz, số thứ tự.
- Tên web là **Nihongo Bloom**. Logo (`src/components/Logo.tsx`): hoa anh đào có chữ 日 ở giữa, nở ra từ ô vở; nụ hoa trên chữ i, hai chữ o là hai bông hoa. Màu lấy từ biến CSS nên trang đăng nhập tự đổi sang màu len. Cùng hình với `src/app/icon.svg`; sửa logo thì vẽ lại `favicon.ico` (16/32/48) và `apple-icon.png` (180). Tiêu đề trang chỉ ghi tên ngắn, layout gốc tự thêm "· Nihongo Bloom".
- Màu có nghĩa: **xanh** = đang chọn, nút chính, đã thuộc; **hồng** = cách đọc (furigana), cần ôn lại. Không dùng gradient trang trí, không đổi màu xen kẽ cho vui.
- Danh sách là các **dòng có đường kẻ**, không lồng thẻ trong thẻ, không viền màu bên trái. Không có đoạn chữ giải thích cách dùng ở đầu mỗi tab.
- Tương phản chữ ≥ 4.5:1 (cả placeholder), furigana ≥ 12px, vùng bấm ≥ 40px.

**Bố cục**
- Header 60px: logo + avatar (menu `Menu.tsx`: tự đóng khi bấm ra ngoài, bấm link, Esc). Thanh điều hướng trái mặc định chỉ có icon (`nn-nav-collapsed`).
- Danh sách bài mặc định **thụt thành cột số bài**; bấm để mở (tìm kiếm, "Đang học, thuộc 12/36 từ"; bộ lọc chỉ hiện khi có từ 9 bài). Chọn một bài thì danh sách tự đóng lại. Nhớ trong localStorage `nn-list-open`.
- Đầu bài lớn (trạng thái, Sửa bài) chỉ ở tab Từ vựng; các tab khác thu nhỏ. Copy JSON, Xoá (xác nhận 2 lần) nằm trong menu ⋯, ở đầu bài nhỏ thì cả trạng thái, Sửa, Chia sẻ cũng vào đó.
- Bảng **Chia sẻ** (chỉ admin là chủ bài): thêm/ngừng chia sẻ theo tên đăng nhập và xem tiến độ từng người nhận (`sharedWith` của `getLesson`: từ đã thuộc/cần ôn, điểm 2 quiz, số câu đã dịch, lần học gần nhất). Không cho xem câu dịch họ gõ.
- ≤ 900px: điều hướng thành thanh dưới đáy (`--navh`), ở màn học ẩn header, nút tên bài mở danh sách bài, menu ⋯ ở góc phải trên.
- 6 tab, số liệu nằm ngay trên tab (`カード 12/36`), đồng bộ với `?tab=` bằng `window.history.replaceState` (không gọi lại server), nhớ tab cuối trong localStorage `nn-tab`. Tab ẩn vẫn được giữ bằng React `<Activity>` để không mất câu đang gõ hay quiz đang làm; vì vậy effect chạy lại mỗi lần hiện tab. Code ở `src/components/lesson/`.
- Hai quiz dùng chung `Quiz.tsx` (phím 1–4 chọn, Enter sang câu). Trả lời sai ở Quiz Kanji thì từ đó chuyển thành "Cần ôn lại". Flashcard: Space lật, ← → chuyển thẻ, sau khi lật thì 1 = Cần ôn lại, 2 = Đã thuộc.
- Tìm kiếm không cần dấu (`fold()` trong `src/lib/text.ts`).
- Tiến độ (thuộc/ôn lại, điểm cao, câu đã dịch, trạng thái) nằm trong state của `LessonView` và được lưu nền bằng Server Action (`src/app/(app)/lessons/(study)/[id]/actions.ts`); lỗi lưu thì hiện toast. Mọi query tiến độ (`src/db/queries/progress.ts`) kiểm tra bài thuộc user trước khi ghi.
- Quiz được trộn **sau khi mount** (trong effect), vì trộn lúc render sẽ khác nhau giữa server và client.
- Phát âm: Web Speech API qua `src/lib/speech.ts` (`speak()`), một hàm duy nhất để sau này thay bằng TTS trên cloud nếu cần. Không dùng TikTok TTS (API không chính thức, cần cookie tài khoản TikTok).
- Hỗ trợ dark mode (`light-dark()`), `prefers-reduced-motion`, `:focus-visible`, vùng bấm tối thiểu 44px như bản gốc.

### 7.1b Trang đăng nhập: vibe "Chiếc khăn gió ấm"
Ngoài trời trở gió, bên trong ấm áp. Trang này có bảng màu riêng, khác màn học: nền hoàng hôn màu yến mạch, đào và hồng phấn; khăn len đỏ rượu `#9e2b35`, gạch `#c8553d`, mù tạt `#e0a53b`, kem `#f4e4cc`; thẻ giấy kem `#fffaf3`; chữ nâu cacao. Tiêu đề dùng font serif Lora (có dấu tiếng Việt).
- Chiếc khăn SVG có vân len, quàng qua đỉnh thẻ; đuôi và tua rua đung đưa nhẹ. Nền có vệt gió và vài chiếc lá bay. Mọi chi tiết trang trí đều `aria-hidden`; khi bật `prefers-reduced-motion` thì lá ẩn và không có chuyển động.
- Form đăng nhập: tên đăng nhập + mật khẩu, ghi chú "Chưa có tài khoản? Nhờ admin tạo cho bạn." Lỗi 429 (thử quá nhiều), 401 (sai thông tin), bị khoá (mã `ACCOUNT_LOCKED`); lỗi khác hiện mã lỗi, không báo là sai mật khẩu. Mọi ô mật khẩu dùng `PasswordInput` (có nút hiện/ẩn).
- Có dark mode (đêm gió màu nâu, khăn vẫn ấm). Không dùng lời bài hát có bản quyền; chỉ lấy cảm hứng không khí.

### 7.1c Luyện nghe
Chi tiết ở [docs/SRS-luyen-nghe.md](docs/SRS-luyen-nghe.md) mục 3–5. Những điều dễ làm hỏng khi sửa:
- Chỉ phát bằng YouTube IFrame Player, không tải tiếng về. Điều khoản YouTube: player luôn hiện, ≥ 200×200px, **không gì được che lên** (đếm ngược và lời thoại nằm ngoài khung), dừng khi tab bị ẩn.
- Điểm dừng dựa vào `getCurrentTime()` của player, không dựa vào đồng hồ. Gọi `unloadModule("captions")` **mỗi lần** player chuyển sang đang phát, vì YouTube tự bật lại phụ đề.
- `seekTo` khi player không ở trạng thái tạm dừng sẽ tự phát, nên `cue()` chờ player dừng hẳn rồi mới tua.
- Lần phát đầu phải từ một cú bấm thật; test bằng script cần Chrome có cửa sổ và sự kiện chuột thật. Trình duyệt trong VS Code chỉ hiện khung đen.
- Dán bản chép lời là tự chia câu: `parseTranscript` (đọc mốc giờ) → `tidyTranscript` (ghép câu, bỏ khoảng trắng do ngắt dòng, bỏ câu hỏi và lượt đọc lại). Không lấy được từ link: YouTube trả bản chép lời rỗng cho yêu cầu ngoài player của họ.
- Không đưa lời thoại của sách vào git, tài liệu hay dữ liệu test.

### 7.2 Màn thêm/sửa bài (`/lessons/new`, `/lessons/[id]/edit`)
Thay ô dán JSON bằng trình soạn thảo theo bước. Đây là các pattern rút ra từ màn nhập của Anki và Quizlet: tự đoán định dạng nhưng cho người dùng sửa lại, xem trước **toàn bộ** các dòng trước khi lưu, và chỉ ra dòng nào lỗi.

Bài mới mở bằng 3 cách bắt đầu (dải tab), chọn xong mới hiện trình soạn thảo; form chưa ai đụng tới thì không báo lỗi:
1. **Nhờ AI đọc ảnh sách** (3 bước đánh số): có nút "Copy câu lệnh" (prompt yêu cầu Claude/ChatGPT xuất JSON đúng schema từ ảnh trang sách). Kiểm tra ngay khi dán; lỗi hiện theo từng bài/từng dòng (`vocab[3] thiếu "m"`). Hợp lệ thì đổ vào trình soạn thảo bên dưới, không lưu thẳng.
2. **Dán bảng từ vựng** (từ Excel, Google Sheets, Quizlet, Anki): tự nhận dấu phân cách (tab/phẩy/chấm phẩy) và cho đổi lại; có bước **ghép cột** (cột nào là Từ, Cách đọc, Nghĩa, Hán Việt, Ví dụ…); xem trước tất cả các dòng, dòng lỗi tô đỏ.
3. **Soạn từ đầu.**

Trình soạn thảo là một stepper, có thể nhảy giữa các bước:
`Thông tin bài → Từ vựng → Ngữ pháp → Quiz ngữ pháp → Luyện dịch → Xem trước & Lưu`
- Từ vựng và các phần khác là **bảng sửa trực tiếp**: Enter ở dòng cuối thì thêm dòng, có nút xoá/kéo để đổi thứ tự, dán nhiều dòng vào bảng thì tách thành nhiều dòng.
- Ô câu ví dụ có **xem trước furigana trực tiếp** khi gõ `漢字{かんじ}` và `[[từ khoá]]`, kèm gợi ý cú pháp ngắn.
- Quiz ngữ pháp: 4 ô lựa chọn và nút radio chọn đáp án đúng (không bắt gõ index).
- Phương án nhiễu cho quiz Kanji không bắt buộc; nếu trống thì quiz tự lấy từ các từ khác trong bài (giống bản HTML).
- Chỉ bắt buộc: `title` và ít nhất 1 từ vựng có `w` + `m`. Các bước khác cho phép bỏ trống.
- **Tự lưu nháp** vào `lesson_drafts` (debounce ~1 giây) và có cảnh báo khi rời trang mà chưa lưu.
- Bước cuối hiển thị bài như ở màn chính (dùng lại component) rồi mới bấm **Lưu bài học**.
- Cùng một component dùng cho cả thêm mới và sửa.

## 8. Deploy lên Vercel từ GitHub

1. Tạo DB Turso: `turso db create nihongo-bloom` → lấy URL (`turso db show --url`) và token (`turso db tokens create nihongo-bloom`). Có thể dùng Turso integration trên Vercel Marketplace để tự điền env.
2. Vercel → **Add New Project → Import** repo GitHub này → khai báo env:

| Biến | Ghi chú |
|---|---|
| `DATABASE_URL` | `libsql://...turso.io` |
| `DATABASE_AUTH_TOKEN` | token Turso |
| `BETTER_AUTH_SECRET` | chuỗi ngẫu nhiên ≥ 32 ký tự (`openssl rand -base64 32`) |
| `BETTER_AUTH_URL` | `https://<domain>.vercel.app` |
| `ADMIN_USERNAME` | tên đăng nhập của admin gốc (mặc định `admin`) |
| `ADMIN_PASSWORD` | mật khẩu admin gốc, ≥ 8 ký tự; chỉ dùng để tạo tài khoản ở lần đăng nhập đầu |

3. Script `build` chạy migration trước khi build: `"build": "drizzle-kit migrate && next build"`, nên mỗi lần push lên `main` Vercel tự migrate và deploy.
4. Đăng nhập bằng `ADMIN_USERNAME`/`ADMIN_PASSWORD`, vào `/admin` tạo tài khoản cho người khác. Không cần seed: mỗi tài khoản mới tự có bài mẫu. Muốn thêm lại thì chạy `npm run db:seed -- <username>` với env trỏ tới DB đó.

Lưu ý gói free:
- Preview deployment dùng **chung DB production** nếu không tách env. Đặt env Preview trỏ sang một DB Turso khác, hoặc tắt preview.
- Giữ function nhẹ: không dùng thư viện native, không xử lý ảnh trên server, đọc dữ liệu một bài bằng 1–2 query (join/batch), không N+1.
- Trang bài học render động (cần session); không dùng ISR cho dữ liệu người dùng.

`.env.example` phải liệt kê đủ các biến trên (để giá trị trống). Không commit `.env*`.

## 9. Lệnh

```bash
npm install
cp .env.example .env.local      # điền BETTER_AUTH_SECRET và ADMIN_PASSWORD
npm run db:migrate              # drizzle-kit migrate (tạo ./data/nihongo.db)
npm run db:seed -- tenban       # (tuỳ chọn) thêm lại bài mẫu cho một tài khoản
npm run user:password -- tenban # cứu hộ: đặt lại mật khẩu + mở khoá; hỏi mật khẩu không hiện ra màn hình
npm run dev                     # http://localhost:3000
npm run lint && npm run typecheck && npm test
npm run db:generate             # sau khi sửa src/db/schema.ts
npm run db:studio               # xem dữ liệu
```

## 10. Quy ước code

- Giao diện viết bằng tiếng Việt (giữ nguyên câu chữ của bản HTML); tên biến, tên hàm và comment trong code bằng tiếng Anh.
- Ưu tiên Server Component; chỉ thêm `"use client"` cho phần tương tác (flashcard, quiz, editor, tìm kiếm sidebar).
- Ghi dữ liệu qua Server Actions đặt trong `src/app/**/actions.ts`. Mỗi action: `requireUser()` → Zod parse → query → `revalidatePath`.
- Logic thuần (tạo câu hỏi quiz Kanji, xáo trộn, chuẩn hoá câu trả lời dịch `norm()`, parser furigana, parser TSV/JSON) đặt trong `src/lib/` và có unit test bằng **Vitest**.
- Bản HTML chặn select/zoom ở vài chỗ; không sao chép những chỗ làm hỏng khả năng truy cập.
- Mỗi thay đổi lớn phải kiểm tra trên trình duyệt (desktop và màn hình < 900px, sáng và tối) trước khi coi là xong.

## 11. Lộ trình

1. ✅ Khởi tạo Next.js 16 + TS + ESLint + Vitest; `globals.css` lấy token từ file HTML; `.env.example`.
2. ✅ DB: schema Drizzle, client libSQL, migration, bài mẫu trích từ `L1` trong file HTML.
3. ✅ Auth: Better Auth (username + mật khẩu, admin tạo tài khoản) + `proxy.ts` + `requireUser()` + trang login.
4. ✅ Màn chính: sidebar, header bài, 6 tab, tiến độ lưu DB. ✅ Trang `/admin` quản lý tài khoản.
5. ✅ Màn thêm/sửa bài: 3 cách nhập (JSON từ AI + prompt mẫu ở `src/lib/ai-prompt.ts`, bảng TSV/CSV, soạn tay), stepper, nháp tự lưu, xem trước. Sửa bài giữ ID dòng cũ nên không mất tiến độ (`updateLesson`).
6. Settings: sao lưu/khôi phục JSON, nhập tiến độ từ localStorage.
7. Security headers, `/security-review`, deploy Vercel + Turso, kiểm tra trên điện thoại.
8. Luyện nghe theo [docs/SRS-luyen-nghe.md](docs/SRS-luyen-nghe.md): ✅ M1 soạn và nghe (chưa thử trên iPhone/Android). Bài nghe tự chia sẻ cho mọi tài khoản. Còn M2 (trước khi nghe, xem tiến độ người học), M3 (ghi âm); M4 chờ chọn gói AI vì S2 chưa đạt.
