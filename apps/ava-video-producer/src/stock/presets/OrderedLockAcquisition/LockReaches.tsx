import { propEq } from "@avandar/utils";
import { getPacedProgress } from "../../primitives/CueFadeIn/getPacedProgress";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { LOCK_CUES } from "./lockCues.constants";
import { LOCK_GRID } from "./lockLayout.constants";
import type { Input } from "./OrderedLockAcquisition.schema";
import type { ReactNode } from "react";

type Props = Pick<Input, "operations" | "resources"> & { frame: number };

/**
 * The way of a guide to each column, in the gaps beside and above the tiles.
 * The way to the farther key runs outside the other, so that they never cross.
 */
const WAYS = [
  { gutter: 314, lane: 152 },
  { gutter: 327, lane: 166 },
];
/** From the upper edge of a strip to the start of its guide. */
const START = 47;
/** From the left edge of a column to its key, and the end below its tray. */
const KEY_X = 220;
const END_Y = 144;
/** The heaviest guide that the gaps have room for. */
const HEAVIEST = 3;

/** From each strip to the key it asks for first, before any key moves. */
export function LockReaches({
  operations,
  resources,
  frame,
}: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const strokeWidth = Math.min(useCappedStroke("hairline"), HEAVIEST);
  const gone = getPacedProgress({ frame, motion, move: LOCK_CUES.guides });
  if (gone === 1) {
    return null;
  }
  return operations.map(({ id, requestedIds }, index) => {
    const column = resources.findIndex(propEq("id", requestedIds[0]));
    const { gutter, lane } = WAYS[column];
    const startY = LOCK_GRID.top + index * LOCK_GRID.row + START;
    const keyX = LOCK_GRID.left + column * LOCK_GRID.column + KEY_X;
    return (
      <g key={id} data-reach={id} opacity={1 - gone}>
        <SteadyShape
          shape={{
            kind: "path",
            d: `M${gutter} ${startY} V${lane} H${keyX} V${END_Y}`,
          }}
          profile={sketch.shape}
          stroke={color.highlight}
          strokeWidth={strokeWidth}
          strokeDasharray={atomic.dash.boundary.join(" ")}
        />
      </g>
    );
  });
}
