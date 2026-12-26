import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { MOST_LINES } from "./wordStackHelpers";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { TextFitHint } from "../../../textFit/textFit.types";
import type { StackedLabel } from "./wordStackHelpers";
import type { ReactNode } from "react";

type Props = {
  /** Where `useWordStack` places each label. */
  places: readonly StackedLabel[];
  /** The authored field of each label. */
  fits: readonly TextFitHint[];
  x: number;
  width: number;
  anchor?: "start" | "end";
  fontSize: FitTextSize;
};

/** Labels under each other that stay in their room under every theme. */
export function WordStack({
  places,
  fits,
  ...column
}: Readonly<Props>): ReactNode {
  return places.map((place, index) => {
    return (
      <LabelInRoom
        key={fits[index].slotId}
        {...place}
        {...column}
        fit={fits[index]}
        maxLines={MOST_LINES}
      />
    );
  });
}
