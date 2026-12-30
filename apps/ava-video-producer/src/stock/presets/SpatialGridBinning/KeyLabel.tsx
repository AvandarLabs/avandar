import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { ONE_LINE } from "./gridPlaces.constants";
import type { FitTextSize } from "../../primitives/FitText/wrapTextToLines";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  /** The index of the point. Its key is the number after it. */
  index: number;
  /** The middle of its figures. */
  x: number;
  y: number;
  width: number;
  fontSize: FitTextSize;
  color: string;
  fit: TextFitHint;
};

/** From a baseline to the middle of figures, as a share of the type size. */
const FIGURE_MIDDLE = 0.36;

/** The number of a point, in its token or in the list of its box. */
export function KeyLabel({ index, y, ...label }: Readonly<Props>): ReactNode {
  return (
    <LabelInRoom
      {...label}
      text={String(index + 1)}
      y={y + FIGURE_MIDDLE * label.fontSize}
      anchor="middle"
      maxLines={ONE_LINE}
      bottom={y + label.fontSize / 2}
    />
  );
}
