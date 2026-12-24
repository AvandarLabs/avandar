import { PaintedFitText } from "../../../primitives/FitText/PaintedFitText/PaintedFitText";
import { getLastBaselineRise } from "../../../primitives/LabelInRoom/getLastBaselineRise";
import { useLabelInRoom } from "../../../primitives/LabelInRoom/useLabelInRoom";
import { ClinicCross } from "../ClinicCross";
import type { ReactNode } from "react";

type Props = { text: string; accent: string };

const FONT_SIZE = 14;
/** Where the last line stands, over the line across the roster. */
const LAST_BASELINE = 130;
/** The room for all lines, from the first of three on. */
const ROOM = { x: 512, y: 93.6, width: 428, bottom: 135 };
/** The cross before the first line, as far up as the middle of a capital. */
const CROSS = { x: 497, rise: 5, reach: 6 };

/** Whose slots these are, with the cross that the clinic itself carries. */
export function RosterHeader({ text, accent }: Readonly<Props>): ReactNode {
  const fitted = useLabelInRoom({
    ...ROOM,
    text,
    fontSize: FONT_SIZE,
    maxLines: 3,
    fit: { slotId: "copy.clinic", fieldPath: ["copy", "clinic"] },
  });
  const y = LAST_BASELINE - (fitted ? getLastBaselineRise(fitted) : 0);
  return (
    <g>
      <ClinicCross
        x={CROSS.x}
        y={y - CROSS.rise}
        reach={CROSS.reach}
        line="headerCross"
        accent={accent}
      />
      <PaintedFitText fitted={fitted} position={{ x: ROOM.x, y }} />
    </g>
  );
}
