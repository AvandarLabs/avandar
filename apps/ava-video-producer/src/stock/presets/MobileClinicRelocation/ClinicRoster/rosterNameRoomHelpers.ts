import { LEAST_LINE_HEIGHT } from "../../../primitives/LabelInRoom/getLeastBottomFromLayout";
import { CAPITAL_DROP } from "../ClinicText/clinicText.constants";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { LabelRoom } from "../../../primitives/LabelInRoom/getRoomyLabelSlot";
import type { TextFitHint } from "../../../textFit/textFit.types";

/** The name of a slot or a person, and the row it stands in. */
export type RosterNamePlace = {
  text: string;
  x: number;
  /** The middle of the row. */
  y: number;
  width: number;
  /** The height the name's row has to itself. */
  pitch: number;
  fit: TextFitHint;
};

/** What a row keeps free over and under its name. */
const MARGIN = 2;

/** The baseline of a name on one line in the middle of its row. */
export function getMiddleBaseline({
  y,
  fontSize,
}: Readonly<{ y: number; fontSize: number }>): number {
  return y + CAPITAL_DROP * fontSize;
}

/**
 * The room for two lines of a name in the middle of its row. A name on one
 * line has to move back to the middle once it is measured.
 */
export function getRosterNameRoom({
  y,
  pitch,
  fontSize,
  ...name
}: Readonly<RosterNamePlace & { fontSize: FitTextSize }>): LabelRoom {
  const halfLine = (LEAST_LINE_HEIGHT * fontSize) / 2;
  return {
    ...{ ...name, fontSize },
    y: getMiddleBaseline({ y, fontSize }) - halfLine,
    maxLines: 2,
    bottom: y + pitch / 2 - MARGIN,
  };
}
