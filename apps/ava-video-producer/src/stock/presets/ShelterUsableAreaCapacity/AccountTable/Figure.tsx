import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { CAP_HEIGHT } from "../WordStack/wordStackHelpers";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { TextFitHint } from "../../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  figure: string;
  x: number;
  anchor: "start" | "middle" | "end";
  /** The height that its middle is on. */
  middle: number;
  width: number;
  fontSize: FitTextSize;
  color?: string;
  fit: TextFitHint;
};

/** The room of one line. Letters set far apart then move closer. */
const ONE_LINE = 2;
/** What a figure may hang under its baseline, as a share of its size. */
const DEPTH = 0.3;

/** A figure on one line, with its middle on a height. */
export function Figure({
  figure,
  middle,
  fontSize,
  ...label
}: Readonly<Props>): ReactNode {
  const y = middle + (CAP_HEIGHT * fontSize) / 2;
  return (
    <LabelInRoom
      {...{ ...label, fontSize, y }}
      text={figure}
      maxLines={ONE_LINE}
      bottom={y + DEPTH * fontSize}
    />
  );
}
