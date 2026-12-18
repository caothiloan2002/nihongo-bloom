import { Fragment } from "react";
import { hasKanji, parseRich, type RubyPart } from "@/lib/text";

function Parts({ parts }: { parts: RubyPart[] }) {
  return parts.map((p, i) =>
    p.ruby ? (
      <ruby key={i}>
        {p.text}
        <rt>{p.ruby}</rt>
      </ruby>
    ) : (
      <Fragment key={i}>{p.text}</Fragment>
    ),
  );
}

/** Renders lesson markup ([[highlight]], 漢字{よみ}) as React elements. Never uses innerHTML. */
export function Rich({ text }: { text: string | null | undefined }) {
  return parseRich(text).map((seg, i) =>
    seg.highlight ? (
      <b key={i} className="hl">
        <Parts parts={seg.parts} />
      </b>
    ) : (
      <Parts key={i} parts={seg.parts} />
    ),
  );
}

/** A vocabulary word, with its reading as furigana when it contains kanji. */
export function Word({ w, r }: { w: string; r: string }) {
  if (!hasKanji(w) || !r) return <>{w}</>;
  return (
    <ruby>
      {w}
      <rt>{r}</rt>
    </ruby>
  );
}
