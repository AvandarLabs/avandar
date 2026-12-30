import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import type { FitTextSize } from "../../primitives/FitText/wrapTextToLines";
import type { LabelCard } from "../../primitives/RoomyLabel/useCardInk";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { Point } from "./reviewLayout.constants";
import type { ReactNode } from "react";

/** Letters reach at most this much of their size under the baseline. */
const DEPTH = 0.35;

type Props = Point & {
  text: string;
  width: number;
  fontSize: FitTextSize;
  card?: LabelCard;
  fit: TextFitHint;
};

/** A number worked out from the page, on one line. */
export function ReviewNumber({
  fontSize,
  ...label
}: Readonly<Props>): ReactNode {
  return (
    <RoomyLabel
      {...label}
      maxLines={1}
      bottom={label.y + DEPTH * fontSize}
      type={{ fontSize, drop: 0 }}
    />
  );
}
