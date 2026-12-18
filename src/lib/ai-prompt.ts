/**
 * Prompt the user copies into Claude / ChatGPT together with photos of a textbook page,
 * so the answer pastes straight into "Dán JSON từ AI". Keep in sync with lesson-schema.ts.
 */
export const AI_PROMPT = `Bạn là trợ lý soạn bài học tiếng Nhật cho người Việt. Từ (các) ảnh trang sách / nội dung tôi gửi kèm, hãy soạn MỘT bài học và trả về DUY NHẤT một khối JSON hợp lệ (không giải thích, không markdown, không chú thích ngoài JSON).

Cấu trúc JSON (giữ đúng tên khoá; khoá nào không có dữ liệu thì để "" hoặc []):
{
  "title": "Tên bài bằng tiếng Việt",            // BẮT BUỘC
  "titleJa": "Tên bài tiếng Nhật",
  "no": 1,                                        // số bài (số nguyên), bỏ qua nếu không rõ
  "level": "N3",                                  // một trong N5, N4, N3, N2, N1
  "topic": "Chủ đề ngắn",
  "source": "Tên sách, số bài",
  "vocab": [                                      // BẮT BUỘC, ít nhất 1 từ
    {
      "w": "連絡",                                // từ (BẮT BUỘC)
      "r": "れんらく",                             // cách đọc hiragana
      "pos": "Danh từ, động từ する",               // loại từ (tiếng Việt)
      "m": "liên lạc",                            // nghĩa tiếng Việt (BẮT BUỘC)
      "hv": "LIÊN LẠC",                           // âm Hán Việt, viết hoa
      "lvl": "N3",                                // cấp JLPT của từ
      "ex": "明日{あした}、[[連絡]]します。",         // câu ví dụ
      "exv": "Ngày mai tôi sẽ liên lạc.",          // nghĩa câu ví dụ
      "dr": ["れんら", "れいらく", "れんかく"],        // 3 cách đọc SAI gần giống (cho quiz Kanji)
      "dk": ["連結", "練絡", "連給"]                 // 3 cách viết Kanji SAI gần giống
    }
  ],
  "grammar": [
    {
      "p": "〜ようにする",                          // mẫu ngữ pháp
      "f": "V(辞書形/ない形) + ようにする",           // công thức
      "m": "cố gắng (tạo thói quen) làm / không làm", // ý nghĩa
      "n": "Sắc thái, lưu ý khi dùng",
      "ex": "毎日{まいにち}運動{うんどう}[[するようにしています]]。",
      "exv": "Tôi đang cố gắng vận động mỗi ngày.",
      "cf": "Phân biệt với mẫu dễ nhầm (nếu có)"
    }
  ],
  "gquiz": [
    {
      "ctx": "Tình huống ngắn (có thể để trống)",
      "q": "健康{けんこう}のために、毎日{まいにち}歩{ある}く（　）います。",  // chỗ trống ghi （　）
      "o": ["ようにして", "ようになって", "ことにして", "ためにして"],           // đúng 4 lựa chọn
      "a": 0,                                     // vị trí đáp án đúng trong "o", đếm từ 0
      "ex": "Giải thích vì sao đúng / sai"
    }
  ],
  "trans": [
    {
      "vi": "Câu tiếng Việt cần dịch",
      "ja": "Đáp án mẫu tiếng Nhật có furigana 漢字{かんじ}",
      "keys": [{ "k": "ようにする", "d": "điểm ngữ pháp / từ khoá cần dùng" }]
    }
  ]
}

Quy tắc định dạng trong các câu tiếng Nhật (ex, q, ja):
- Furigana: viết ngay sau cụm Kanji trong ngoặc nhọn, ví dụ 漢字{かんじ}. Chỉ đặt cho cụm Kanji liền nhau, không bao phần hiragana.
- Tô đậm từ / mẫu đang học: bọc trong [[ ]], ví dụ [[連絡]]します.
- Không dùng HTML.

Yêu cầu nội dung:
- Lấy hết từ vựng và ngữ pháp có trong trang; giữ đúng thứ tự của sách.
- Nghĩa và giải thích viết bằng tiếng Việt tự nhiên, ngắn gọn.
- Mỗi mẫu ngữ pháp có ít nhất 1 câu quiz; thêm 3–5 câu luyện dịch dùng từ và mẫu của bài.
- Trộn vị trí đáp án đúng trong "o" (không phải lúc nào cũng là 0).
- Kiểm tra lại: JSON phải parse được (dấu ngoặc kép thẳng ", không dấu phẩy thừa, không comment).`;
