import { getWordMaskFromPosition } from "./getWordMaskFromPosition";
import type { Drawing } from "./WordReveal.types";
import type { ReactNode } from "react";

type Props = Drawing;

/** Renders the word masks layer for WordReveal. */
export function WordMasks({
  words,
  id,
}: Readonly<Pick<Props, "words" | "id">>): ReactNode {
  return (
    <defs>
      {words.map((word, wordIndex) => {
        return (
          <clipPath id={`${id}-word-${wordIndex}`} key={word.word}>
            <rect {...getWordMaskFromPosition(word)} />
          </clipPath>
        );
      })}
    </defs>
  );
}
