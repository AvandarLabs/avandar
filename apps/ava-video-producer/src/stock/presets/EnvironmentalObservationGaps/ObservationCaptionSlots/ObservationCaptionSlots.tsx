import { FitText } from "../../../primitives/FitText/FitText";
import type { TextFitHint } from "../../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  labels: ReadonlyArray<{
    text: string;
    x: number;
    y: number;
    width: number;
    maxLines: number;
    fit: TextFitHint;
  }>;
};

/** Renders the text label with authored geometry. */
export function ObservationCaptionSlots({
  labels,
}: Readonly<Props>): ReactNode {
  return (
    <>
      {labels.map(({ text, x, y, width, maxLines, fit }) => {
        return (
          <FitText
            key={`${x}:${y}`}
            fit={fit}
            {...{ text, x, y, width }}
            fontSize={12}
            maxLines={maxLines}
            breakLongWords
            normalizeWhitespace
          />
        );
      })}
    </>
  );
}
