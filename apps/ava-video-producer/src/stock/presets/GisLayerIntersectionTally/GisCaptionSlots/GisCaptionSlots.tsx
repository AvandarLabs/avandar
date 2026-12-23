import { FitText } from "../../../primitives/FitText/FitText";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { TextFitHint } from "../../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  slots: GisCaptionSlot[];
};

/** Renders the slots layer with authored geometry. */
export function GisCaptionSlots({ slots }: Readonly<Props>): ReactNode {
  return (
    <>
      {slots.map(([text, x, y, width, fontSize, maxLines, fit, color]) => {
        return (
          <FitText
            key={`${x}:${y}`}
            {...{ text, x, y, width, fontSize, maxLines, fit, color }}
            breakLongWords
            normalizeWhitespace
          />
        );
      })}
    </>
  );
}
/** Coordinates, wrapping budget and authored identity of a GIS caption. */
export type GisCaptionSlot = [
  text: string,
  x: number,
  y: number,
  width: number,
  fontSize: FitTextSize,
  maxLines: number,
  fit: TextFitHint,
  color?: string,
];
