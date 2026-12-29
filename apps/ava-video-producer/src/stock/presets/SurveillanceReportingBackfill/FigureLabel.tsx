import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import type { FitTextSize } from "../../primitives/FitText/wrapTextToLines";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  value: number;
  /** The middle of the figure. */
  x: number;
  y: number;
  width: number;
  fontSize: FitTextSize;
  color?: string;
  fit: TextFitHint;
};

/**
 * A second line that has no room under the first one. Letters that a theme
 * sets far apart then move closer until the figure stays on one line.
 */
const ONE_LINE = { maxLines: 2, room: 2 };

/** A counted number, centered over or beside what it counts. */
export function FigureLabel({
  value,
  y,
  ...label
}: Readonly<Props>): ReactNode {
  return (
    <LabelInRoom
      {...{ ...label, y }}
      text={String(value)}
      maxLines={ONE_LINE.maxLines}
      bottom={y + ONE_LINE.room}
      anchor="middle"
    />
  );
}
