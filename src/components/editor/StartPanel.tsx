"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { AI_PROMPT } from "@/lib/ai-prompt";
import {
  DELIMITERS,
  VOCAB_FIELDS,
  detectDelimiter,
  guessColumns,
  mapRows,
  parseDelimited,
  type ColumnMap,
  type Delimiter,
  type TableRow,
} from "@/lib/import/delimited";
import { MAX_IMPORT_BYTES, parseLessonJson } from "@/lib/import/json";
import type { Lesson } from "@/lib/lesson-schema";
import styles from "./editor.module.css";

export type StartMode = "json" | "table" | "blank";

const WAYS: { key: StartMode; title: string; text: string }[] = [
  { key: "json", title: "Dán JSON từ AI", text: "Gửi ảnh trang sách cho Claude/ChatGPT kèm prompt mẫu, rồi dán kết quả vào đây." },
  { key: "table", title: "Dán bảng từ vựng", text: "Copy từ Excel, Google Sheets, Quizlet hoặc Anki. Tự nhận cột, bạn chỉnh lại được." },
  { key: "blank", title: "Soạn từ đầu", text: "Gõ trực tiếp từng từ, mẫu ngữ pháp và câu luyện dịch." },
];

export function StartPanel({
  mode,
  onMode,
  editing,
  onLesson,
  onRows,
}: {
  mode: StartMode | null;
  onMode: (m: StartMode | null) => void;
  /** True when editing a saved lesson (importing replaces its content). */
  editing: boolean;
  onLesson: (l: Lesson) => void;
  onRows: (rows: TableRow[]) => void;
}) {
  return (
    <section className={styles.card} aria-labelledby="start-title">
      <h2 id="start-title">{editing ? "Nhập thêm dữ liệu" : "Bắt đầu"}</h2>
      <div className={styles.ways} role="group" aria-label="Cách nhập bài">
        {WAYS.filter((w) => !(editing && w.key === "blank")).map((w) => (
          <button
            key={w.key}
            type="button"
            className={`${styles.way} ${mode === w.key ? styles.on : ""}`}
            aria-pressed={mode === w.key}
            onClick={() => onMode(mode === w.key ? null : w.key)}
          >
            <b>{w.title}</b>
            <span>{w.text}</span>
          </button>
        ))}
      </div>
      {mode === "json" && <JsonImport editing={editing} onLesson={onLesson} />}
      {mode === "table" && <TableImport onRows={onRows} />}
    </section>
  );
}

/* ---------- 1. JSON from an AI ---------- */

function JsonImport({ editing, onLesson }: { editing: boolean; onLesson: (l: Lesson) => void }) {
  const [text, setText] = useState("");
  const [pick, setPick] = useState(0);
  const [copied, setCopied] = useState<"" | "ok" | "fail">("");
  const deferred = useDeferredValue(text);
  const result = useMemo(() => (deferred.trim() ? parseLessonJson(deferred) : null), [deferred]);

  async function copyPrompt() {
    try {
      await navigator.clipboard.writeText(AI_PROMPT);
      setCopied("ok");
    } catch {
      setCopied("fail"); // shows the prompt in a box to copy by hand
    }
  }

  return (
    <div className={styles.card} style={{ boxShadow: "none", padding: 0 }}>
      <ol className={styles.steps3}>
        <li>Bấm <b>Copy prompt mẫu</b>.</li>
        <li>Mở Claude hoặc ChatGPT, dán prompt và gửi kèm ảnh trang sách.</li>
        <li>Copy câu trả lời (JSON) và dán vào ô bên dưới. Có lỗi thì sửa ngay tại đây hoặc nhờ AI sửa.</li>
      </ol>
      <div className={styles.row}>
        <button type="button" className="btn bl" onClick={copyPrompt}>
          {copied === "ok" ? "✓ Đã copy prompt" : "Copy prompt mẫu"}
        </button>
        <details>
          <summary className="btn gh" style={{ listStyle: "none" }}>
            Xem prompt
          </summary>
          <textarea className={`inp ${styles.big} ${styles.promptBox}`} readOnly value={AI_PROMPT} aria-label="Prompt mẫu" />
        </details>
      </div>
      {copied === "fail" && (
        <>
          <p className={styles.muted}>Trình duyệt không cho copy tự động. Chọn hết nội dung bên dưới rồi copy:</p>
          <textarea
            className={`inp ${styles.big} ${styles.promptBox}`}
            readOnly
            value={AI_PROMPT}
            aria-label="Prompt mẫu"
            onFocus={(e) => e.currentTarget.select()}
          />
        </>
      )}
      <textarea
        className={`inp ${styles.big}`}
        spellCheck={false}
        value={text}
        maxLength={MAX_IMPORT_BYTES}
        onChange={(e) => {
          setText(e.target.value);
          setPick(0);
        }}
        placeholder='{"title": "…", "vocab": [ … ]}'
        aria-label="JSON bài học"
      />
      {result && !result.ok && (
        <ul className={styles.errs} aria-live="polite">
          {result.errors.map((e, i) => (
            <li key={i}>{e}</li>
          ))}
        </ul>
      )}
      {result?.ok && (
        <>
          <p className={styles.okLine} aria-live="polite">
            ✓ Hợp lệ
            {result.lessons.length > 1 ? `: ${result.lessons.length} bài` : ""}.{" "}
            {summary(result.lessons[Math.min(pick, result.lessons.length - 1)])}
          </p>
          <div className={styles.row}>
            {result.lessons.length > 1 && (
              <select className="inp" style={{ width: "auto" }} value={pick} onChange={(e) => setPick(+e.target.value)} aria-label="Chọn bài">
                {result.lessons.map((l, i) => (
                  <option key={i} value={i}>
                    Bài {i + 1}: {l.title}
                  </option>
                ))}
              </select>
            )}
            <button type="button" className="btn pk" onClick={() => onLesson(result.lessons[Math.min(pick, result.lessons.length - 1)])}>
              {editing ? "Thay nội dung bài bằng JSON này" : "Đưa vào trình soạn thảo"}
            </button>
          </div>
          {editing && <p className={styles.muted}>Tiến độ học của các từ cũ sẽ không giữ lại được nếu thay toàn bộ nội dung.</p>}
        </>
      )}
    </div>
  );
}

const summary = (l: Lesson) =>
  `“${l.title}”: ${l.vocab.length} từ, ${l.grammar.length} mẫu ngữ pháp, ${l.gquiz.length} câu quiz, ${l.trans.length} câu dịch.`;

/* ---------- 2. Vocabulary table ---------- */

function TableImport({ onRows }: { onRows: (rows: TableRow[]) => void }) {
  const [text, setText] = useState("");
  const [delim, setDelim] = useState<Delimiter | null>(null); // null = auto
  const [header, setHeader] = useState<boolean | null>(null);
  const [map, setMap] = useState<ColumnMap | null>(null);

  const d = delim ?? detectDelimiter(text);
  const cells = useMemo(() => parseDelimited(text, d), [text, d]);
  const guess = useMemo(() => guessColumns(cells), [cells]);
  const width = guess.map.length;
  const columns: ColumnMap = map && map.length === width ? map : guess.map;
  const hasHeader = header ?? guess.hasHeader;
  const rows = useMemo(() => mapRows(cells, columns, hasHeader), [cells, columns, hasHeader]);
  const good = rows.filter((r) => !r.error);
  const used = columns.filter(Boolean);

  return (
    <div className={styles.card} style={{ boxShadow: "none", padding: 0 }}>
      <textarea
        className={`inp ${styles.big}`}
        spellCheck={false}
        value={text}
        maxLength={MAX_IMPORT_BYTES}
        onChange={(e) => {
          setText(e.target.value);
          setMap(null);
          setHeader(null);
        }}
        placeholder={"連絡\tれんらく\tliên lạc\tLIÊN LẠC\n予定\tよてい\tdự định\tDỰ ĐỊNH"}
        aria-label="Bảng từ vựng"
      />
      {cells.length > 0 && (
        <>
          <div className={styles.row}>
            <label className={styles.row}>
              <span className={styles.muted}>Phân cách:</span>
              <select className="inp" style={{ width: "auto" }} value={delim ?? "auto"} onChange={(e) => {
                setDelim(e.target.value === "auto" ? null : (e.target.value as Delimiter));
                setMap(null);
              }}>
                <option value="auto">Tự nhận ({DELIMITERS.find((x) => x.value === d)?.label})</option>
                {DELIMITERS.map((x) => (
                  <option key={x.label} value={x.value}>
                    {x.label}
                  </option>
                ))}
              </select>
            </label>
            <label className={styles.row}>
              <input type="checkbox" checked={hasHeader} onChange={(e) => setHeader(e.target.checked)} />
              <span>Dòng đầu là tiêu đề</span>
            </label>
          </div>

          <div>
            <p className={styles.muted} style={{ marginBottom: 6 }}>
              Ghép cột: mỗi cột trong bảng của bạn là gì? (bắt buộc có <b>Từ</b> và <b>Nghĩa</b>)
            </p>
            <div className={styles.mapGrid}>
              {columns.map((f, i) => (
                <label key={i}>
                  Cột {i + 1}
                  {hasHeader && cells[0]?.[i] ? ` “${cells[0][i].slice(0, 16)}”` : ""}
                  <select
                    className="inp"
                    value={f}
                    onChange={(e) => {
                      const v = e.target.value as ColumnMap[number];
                      // A field can only be on one column: clear it elsewhere.
                      setMap(columns.map((x, j) => (j === i ? v : x === v ? "" : x)));
                    }}
                  >
                    <option value="">— Bỏ qua —</option>
                    {VOCAB_FIELDS.map((vf) => (
                      <option key={vf.key} value={vf.key}>
                        {vf.label}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
          </div>

          <div className={styles.tableScroll}>
            <table className={styles.ptable}>
              <thead>
                <tr>
                  <th>#</th>
                  {VOCAB_FIELDS.filter((f) => used.includes(f.key)).map((f) => (
                    <th key={f.key}>{f.label}</th>
                  ))}
                  <th>Tình trạng</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i} className={r.error ? styles.bad : ""}>
                    <td className={styles.num}>{i + 1}</td>
                    {VOCAB_FIELDS.filter((f) => used.includes(f.key)).map((f) => (
                      <td key={f.key} lang={f.key === "w" || f.key === "r" || f.key === "ex" ? "ja" : undefined}>
                        {r.row[f.key]}
                      </td>
                    ))}
                    <td>{r.error ?? "✓"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className={styles.row}>
            <button type="button" className="btn pk" disabled={!good.length} onClick={() => onRows(good.map((r) => r.row))}>
              Thêm {good.length} từ vào bài
            </button>
            {rows.length > good.length && (
              <span className={styles.muted}>{rows.length - good.length} dòng lỗi (tô đỏ) sẽ bị bỏ qua.</span>
            )}
          </div>
        </>
      )}
    </div>
  );
}
