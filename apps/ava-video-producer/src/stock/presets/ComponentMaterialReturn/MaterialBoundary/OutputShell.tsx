import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { MATERIAL_CUES } from "../materialCues.constants";
import { DeviceFoot } from "./DeviceFoot";
import { MaterialBoundaryShared } from "./MaterialBoundaryShared";
import type { MaterialBoard, Point } from "../getMaterialBoardFromInput";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  isAppliance: boolean;
  /** The upper left corner of every part inside. */
  parts: readonly Point[];
  board: MaterialBoard;
  stroke: string;
  strokeWidth: number;
};

/** From the parts to the shell around them. */
const MARGIN = 7;

/** The shell that closes around the parts of the new device. */
export function OutputShell({
  frame,
  isAppliance,
  parts,
  board: { floor, part },
  ...line
}: Readonly<Props>): ReactNode {
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const columns = parts.map(({ x }) => {
    return x;
  });
  const rows = parts.map(({ y }) => {
    return y;
  });
  const left = Math.min(...columns) - MARGIN;
  const right = Math.max(...columns) + part.width + MARGIN;
  const top = Math.min(...rows) - MARGIN;
  return (
    <CueFadeIn
      data-output-shell="physical"
      frame={frame}
      cue={MATERIAL_CUES.close}
      last={MATERIAL_CUES.settled}
      step="exit"
    >
      <SteadyRect
        {...line}
        x={left}
        y={top}
        width={right - left}
        height={floor - top}
        rx={scales.corner(
          isAppliance
            ? MaterialBoundaryShared.APPLIANCE_CORNER
            : MaterialBoundaryShared.MODULE_CORNER,
        )}
        fill="none"
      />
      <DeviceFoot {...{ ...line, left, right, isAppliance }} y={floor} />
    </CueFadeIn>
  );
}
