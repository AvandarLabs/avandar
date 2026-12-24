import { SketchedShape } from "../../../primitives/SketchedShape";
import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getHatchPath } from "../CellSign/getHatchPath";
import { GATE } from "../suppressionPlaces.constants";
import { useSignColors } from "../useSignColors";
import type { ReactNode } from "react";

type Props = {
  /** The middle of the gate. */
  x: number;
  y: number;
  /** How far it is shut, from 0 to 1. */
  shut: number;
  /** The index of the cell it belongs to. None for the one beside the rule. */
  index?: number;
  cellId?: string;
};

/** The heaviest line a gate has room for. */
const MOST_STROKE = 2;
const NUM_CROSSES = 7;

/**
 * A gate in the edge of a card. It stands half shut until the rule is applied.
 * A gate that holds something back is crossed out like the sign for it.
 */
export function CellGate({
  x,
  y,
  shut,
  index,
  cellId,
}: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const { heldBack, quiet } = useSignColors();
  const strokeWidth = Math.min(useCappedStroke("hairline"), MOST_STROKE);
  const { width, height } = GATE;
  const slot = { x: x - width / 2, y: y - height / 2, height, strokeWidth };
  const isShut = shut === 1;
  return (
    <g>
      <SteadyRect {...{ ...slot, width }} fill={color.ground} stroke={quiet} />
      <SteadyRect
        data-threshold-shutter={cellId}
        {...slot}
        width={width * shut}
        fill={isShut ? color.ground : quiet}
        stroke={shut === 0 ? "none" : isShut ? heldBack : quiet}
      />
      {isShut ? (
        <SketchedShape
          data-gate-hatch={index}
          shape={{
            kind: "path",
            d: getHatchPath({ ...slot, width, numCrosses: NUM_CROSSES }),
          }}
          profile={{ ...sketch.shape, roughness: 0 }}
          fill="none"
          stroke={heldBack}
          strokeWidth={strokeWidth}
        />
      ) : undefined}
    </g>
  );
}
