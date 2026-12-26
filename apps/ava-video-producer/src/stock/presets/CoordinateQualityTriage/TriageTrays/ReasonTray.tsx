import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { OutcomeTally } from "../OutcomeTally";
import { TRAY } from "../triagePlaces.constants";
import type {
  LabelRoom,
  RoomyType,
} from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Reason } from "../getTrayPlaces";
import type { ReactNode } from "react";

type Props = {
  reason: Reason;
  /** Its place among the trays, from the left. */
  place: number;
  words: LabelRoom;
  type: RoomyType;
  numOutcomeRows: number;
  numRows: number;
};

/** The heaviest edge that leaves the keys in the tray free. */
const HEAVIEST = 2;
/** From the middle of the tray down to the baseline of its tally. */
const TALLY_BASELINE = 7;

/** A tray for the keys of one reason, with its tally inside and words below. */
export function ReasonTray({
  reason,
  place,
  words,
  type,
  numOutcomeRows,
  numRows,
}: Readonly<Props>): ReactNode {
  const { color, corner } = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const x = TRAY.x + place * TRAY.pitch;
  return (
    <g>
      <SteadyRect
        data-tray-body={reason}
        x={x}
        y={TRAY.y}
        width={TRAY.width}
        height={TRAY.height}
        rx={shapes.corner(corner.cell)}
        fill="none"
        stroke={color.line}
        strokeWidth={Math.min(useCappedStroke("hairline"), HEAVIEST)}
      />
      <OutcomeTally
        {...{ numOutcomeRows, numRows }}
        outcome={reason}
        at={{
          x: x + TRAY.tally,
          y: TRAY.y + TRAY.height / 2 + TALLY_BASELINE,
        }}
      />
      <RoomyLabel
        {...words}
        {...{ x, type }}
        fit={{ slotId: `labels.${reason}`, fieldPath: ["labels", reason] }}
      />
    </g>
  );
}
