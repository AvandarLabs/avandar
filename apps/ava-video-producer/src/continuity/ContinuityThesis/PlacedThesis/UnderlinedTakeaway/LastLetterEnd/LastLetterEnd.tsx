import css from "./LastLetterEnd.module.css";
import type { ReactNode } from "react";

type Props = { text: string };

const GRAPHEMES: Intl.Segmenter = new Intl.Segmenter("und", {
  granularity: "grapheme",
});

/** Words whose last letter has no space behind it for a line to run into. */
export function LastLetterEnd({ text }: Readonly<Props>): ReactNode {
  const last = Array.from(GRAPHEMES.segment(text)).at(-1)?.segment ?? "";
  return (
    <>
      {text.slice(0, text.length - last.length)}
      <span className={css.lastLetterEnd}>{last}</span>
    </>
  );
}
