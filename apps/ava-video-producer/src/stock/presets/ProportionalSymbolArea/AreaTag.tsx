import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { FIGURE_MIDDLE, TAG_ROOM } from "./areaPlaces.constants";
import type { FitTextSize } from "../../primitives/FitText/wrapTextToLines";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  text: string;
  x: number;
  /** The middle of its figures. */
  y: number;
  fontSize: FitTextSize;
  color?: string;
  anchor?: "start" | "middle";
  fit: TextFitHint;
};

/** A site's number or its value: one short text around the middle of a line. */
export function AreaTag({
  y,
  fontSize,
  anchor = "middle",
  ...tag
}: Readonly<Props>): ReactNode {
  return (
    <LabelInRoom
      {...{ ...tag, anchor, fontSize }}
      y={y + FIGURE_MIDDLE * fontSize}
      width={TAG_ROOM.width}
      maxLines={1}
      bottom={y + TAG_ROOM.height}
    />
  );
}
