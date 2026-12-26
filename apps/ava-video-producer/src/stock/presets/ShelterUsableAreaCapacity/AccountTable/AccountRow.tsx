import { useWordStack } from "../WordStack/useWordStack";
import { WordStack } from "../WordStack/WordStack";
import { Figure } from "./Figure";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { TextFitHint } from "../../../textFit/textFit.types";
import type { StackRoom } from "../WordStack/wordStackHelpers";
import type { ComponentProps, ReactNode } from "react";

type Props = {
  figure: Omit<ComponentProps<typeof Figure>, "middle">;
  labels: ReadonlyArray<{ text: string; fit: TextFitHint }>;
  words: { x: number; width: number; fontSize: FitTextSize };
  room: StackRoom;
};

/** A figure and, right beside its middle, the words that say what it is. */
export function AccountRow({
  figure,
  labels,
  words,
  room,
}: Readonly<Props>): ReactNode {
  const { width, fontSize } = words;
  const texts = labels.map(({ text }) => {
    return text;
  });
  const fits = labels.map(({ fit }) => {
    return fit;
  });
  const { labels: places, middle } = useWordStack({
    ...{ texts, width, fontSize, room },
  });
  return (
    <g>
      <Figure {...figure} middle={middle} />
      <WordStack {...{ ...words, places, fits }} />
    </g>
  );
}
