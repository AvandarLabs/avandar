import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DeviceFoot } from "./DeviceFoot";
import { ReturnedLid } from "./ReturnedLid";
import type { MaterialBoard } from "../getMaterialBoardFromInput";
import type { ReactNode } from "react";

type Props = {
  board: MaterialBoard;
  frame: number;
  isAppliance: boolean;
  stroke: string;
  strokeWidth: number;
};

/** The walls hold two rows of parts. */
const NUM_ROWS = 2;

/** The returned device as an open tray, and the lid that leaves it. */
export function ReturnedShell({
  board: { floor, halfZone, middles, pitch },
  frame,
  isAppliance,
  ...line
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const [left, right] = [
    middles.returned - halfZone,
    middles.returned + halfZone,
  ];
  const top = floor - NUM_ROWS * pitch.y;
  return (
    <g>
      <g data-zone="returned" data-returned-shell="physical">
        <SteadyShape
          {...line}
          profile={sketch.shape}
          fill="none"
          shape={{
            kind: "path",
            d: `M${left} ${top}V${floor}H${right}V${top}`,
          }}
        />
        <DeviceFoot {...{ ...line, left, right, isAppliance }} y={floor} />
      </g>
      <ReturnedLid {...{ ...line, frame, left, right, top }} />
    </g>
  );
}
