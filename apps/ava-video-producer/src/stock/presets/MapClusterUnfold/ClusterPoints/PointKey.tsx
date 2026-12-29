import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { TextFitHint } from "../../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  text: string;
  /** The middle of its figures. */
  x: number;
  y: number;
  fontSize: FitTextSize;
  color: string;
  fit: TextFitHint;
};

/** From a baseline to the middle of figures, as a share of the type size. */
const FIGURE_MIDDLE = 0.36;
/** More than the numbers of all points ever take. */
const WIDTH = 200;

/** The number of a point, or the numbers of all points in one place. */
export function PointKey({ y, ...key }: Readonly<Props>): ReactNode {
  const { fontSize } = key;
  return (
    <LabelInRoom
      {...key}
      y={y + FIGURE_MIDDLE * fontSize}
      anchor="middle"
      width={WIDTH}
      maxLines={1}
      bottom={y + fontSize}
    />
  );
}
