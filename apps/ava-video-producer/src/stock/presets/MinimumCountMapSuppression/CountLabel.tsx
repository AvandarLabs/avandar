import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { CARD_ROOMS, ONE_LINE } from "./suppressionPlaces.constants";
import type { FitTextSize } from "../../primitives/FitText/wrapTextToLines";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  value: number;
  /** Its middle. */
  x: number;
  /** Its baseline. */
  y: number;
  fontSize: FitTextSize;
  /** The theme's color for exact data by default. */
  color?: string;
  fit: TextFitHint;
};

/** The count of a cell, on a card or on its way. */
export function CountLabel({ value, y, ...label }: Readonly<Props>): ReactNode {
  return (
    <LabelInRoom
      {...label}
      text={String(value)}
      y={y}
      anchor="middle"
      width={CARD_ROOMS.countWidth}
      maxLines={ONE_LINE}
      bottom={y + label.fontSize / 4}
    />
  );
}
