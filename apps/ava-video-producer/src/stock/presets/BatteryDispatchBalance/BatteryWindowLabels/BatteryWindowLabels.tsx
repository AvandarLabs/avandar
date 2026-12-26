import { FitText } from "../../../primitives/FitText/FitText";
import type { TextFitHint } from "../../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  labels: Array<{
    text: string;
    x: number;
    y: number;
    width: number;
    fit: TextFitHint;
  }>;
};

/** Renders the text label with authored geometry. */
export function BatteryWindowLabels({ labels }: Readonly<Props>): ReactNode {
  return (
    <>
      {labels.map(({ text, x, y, width, fit }) => {
        return (
          <FitText
            key={`${x}:${y}`}
            {...{ text, x, y, width, fit }}
            fontSize={12}
            maxLines={3}
            breakLongWords
            normalizeWhitespace
          />
        );
      })}
    </>
  );
}
