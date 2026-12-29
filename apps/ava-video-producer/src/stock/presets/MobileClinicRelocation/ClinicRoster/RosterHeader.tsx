import { PaintedFitText } from "../../../primitives/FitText/PaintedFitText/PaintedFitText";
import { getLastBaselineRise } from "../../../primitives/LabelInRoom/getLastBaselineRise";
import { ClinicCross } from "../ClinicCross";
import { CAPITAL_DROP, LETTER_RISE } from "../ClinicText/clinicText.constants";
import { useClinicLabel } from "../ClinicText/useClinicLabel";
import { useClinicTextSize } from "../ClinicText/useClinicTextSize";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { LabelRoom } from "../../../primitives/LabelInRoom/getRoomyLabelSlot";
import type { ReactNode } from "react";

type Props = { text: string; accent: string };

const USUAL_SIZE = 14;
/** Where the last line stands, over the line across the roster. */
const LAST_BASELINE = 130;
/** The room for three lines, from the tallest letters of the first one on. */
const ROOM = { x: 512, top: 82.6, width: 428, bottom: 135 };
/** The cross before the first line, in the middle of its capitals. */
const CROSS = { x: 497, reach: 6 };

function _getRoom({
  text,
  fontSize,
}: Readonly<{ text: string; fontSize: FitTextSize }>): LabelRoom {
  const { top, ...column } = ROOM;
  return {
    ...{ ...column, text, fontSize },
    y: top + LETTER_RISE * fontSize,
    maxLines: 3,
    fit: { slotId: "copy.clinic", fieldPath: ["copy", "clinic"] },
  };
}

/** Whose slots these are, with the cross that the clinic itself carries. */
export function RosterHeader({ text, accent }: Readonly<Props>): ReactNode {
  const fontSize = useClinicTextSize({
    usualSize: USUAL_SIZE,
    getRooms: (size) => {
      return [_getRoom({ text, fontSize: size })];
    },
  });
  const fitted = useClinicLabel(_getRoom({ text, fontSize }));
  const y = LAST_BASELINE - (fitted ? getLastBaselineRise(fitted) : 0);
  return (
    <g>
      <ClinicCross
        x={CROSS.x}
        y={y - CAPITAL_DROP * fontSize}
        reach={CROSS.reach}
        line="headerCross"
        accent={accent}
      />
      <PaintedFitText fitted={fitted} position={{ x: ROOM.x, y }} />
    </g>
  );
}
