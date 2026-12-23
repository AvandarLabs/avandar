import { FitText } from "../../../primitives/FitText/FitText";
import type { ReactNode } from "react";

type CaptionLabel = {
  text: string;
  x: number;
  y: number;
  width: number;
  maxLines: number;
  fieldPath: ReadonlyArray<string | number>;
};

type Props = { labels: readonly CaptionLabel[] };

/** Renders the text label with authored geometry. */
export function HabitatCaptionSlots({ labels }: Readonly<Props>): ReactNode {
  return (
    <>
      {labels.map(({ fieldPath, text, x, y, width, maxLines }) => {
        return (
          <FitText
            key={`${x}:${y}`}
            {...{ text, x, y, width }}
            fit={{ slotId: fieldPath.join("."), fieldPath }}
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
