import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { TextFitHint } from "../../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  fits: readonly TextFitHint[];
  labels: Array<[string, number, number, number, FitTextSize]>;
};

/** Renders the text label with authored geometry. */
export function MarketCaptionSlots({
  labels,
  fits,
}: Readonly<Props>): ReactNode {
  return (
    <>
      {labels.map(([text, x, y, width, fontSize], index) => {
        return (
          <LabelInRoom
            key={`${x}:${y}`}
            {...{ text, x, y, width, fontSize }}
            maxLines={3}
            fit={fits[index]}
            bottom={y + 37}
          />
        );
      })}
    </>
  );
}
