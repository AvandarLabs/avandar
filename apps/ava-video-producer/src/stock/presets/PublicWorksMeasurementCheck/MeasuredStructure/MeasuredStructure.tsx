import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { useQuietLineColor } from "../../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  PROMISE_TOP,
  STRUCTURE_FOOT,
  STRUCTURE_TOP,
  ZERO_X,
} from "../measurementLayout.constants";
import { StructureDetail } from "./StructureDetail";
import type { Input } from "../PublicWorksMeasurementCheck.schema";
import type { Measurement } from "../useMeasurement";
import type { ReactNode } from "react";

type Props = { input: Input; measurement: Measurement; accent: string };

/** The dash of the promised outline the built structure is measured against. */
export const PROMISED_DASH = "6 5";
const RAIL_HEIGHT = 10;

/** What was built, in front of the outline of what was promised. */
export function MeasuredStructure({
  input: { structure },
  measurement: { promisedX, observedX },
  accent,
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const quiet = useQuietLineColor({ accent, on: "ground" });
  const isLowWall = structure === "low-wall";
  return (
    <g>
      <SteadyRect
        data-promised-outline=""
        x={ZERO_X}
        y={PROMISE_TOP}
        width={promisedX - ZERO_X}
        height={STRUCTURE_FOOT - PROMISE_TOP}
        fill="none"
        stroke={quiet}
        strokeDasharray={PROMISED_DASH}
      />
      <SteadyRect
        data-actual-structure={structure}
        x={ZERO_X}
        y={STRUCTURE_TOP}
        width={observedX - ZERO_X}
        height={isLowWall ? STRUCTURE_FOOT - STRUCTURE_TOP : RAIL_HEIGHT}
        fill={isLowWall ? color.surface : accent}
        stroke={accent}
      />
      <StructureDetail isLowWall={isLowWall} endX={observedX} accent={accent} />
    </g>
  );
}
