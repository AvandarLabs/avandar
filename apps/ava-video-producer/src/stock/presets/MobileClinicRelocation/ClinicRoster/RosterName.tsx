import { PaintedFitText } from "../../../primitives/FitText/PaintedFitText/PaintedFitText";
import { getLastBaselineRise } from "../../../primitives/LabelInRoom/getLastBaselineRise";
import { useLabelInRoom } from "../../../primitives/LabelInRoom/useLabelInRoom";
import type { TextFitHint } from "../../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  text: string;
  x: number;
  /** The middle of the row. */
  y: number;
  width: number;
  fontSize: 12 | 14;
  /** The height the name's row has to itself. */
  pitch: number;
  fit: TextFitHint;
};

/** From the middle of a capital down to its baseline, by type size. */
const CAPITAL_DROP = 0.36;
/** Half the distance of two lines that are set as tight as lines get. */
const HALF_LINE = 0.65;
/** What a row keeps free over and under its name. */
const MARGIN = 2;

/** The name of a slot or a person, in the middle of its row. */
export function RosterName({
  text,
  x,
  y,
  width,
  fontSize,
  pitch,
  fit,
}: Readonly<Props>): ReactNode {
  const middle = y + CAPITAL_DROP * fontSize;
  const fitted = useLabelInRoom({
    ...{ text, x, width, fontSize, fit },
    // Room for two lines. Fewer move back to the middle once measured.
    y: middle - HALF_LINE * fontSize,
    maxLines: 2,
    bottom: y + pitch / 2 - MARGIN,
  });
  const rise = fitted ? getLastBaselineRise(fitted) : 0;
  return (
    <PaintedFitText fitted={fitted} position={{ x, y: middle - rise / 2 }} />
  );
}
