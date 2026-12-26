import { SketchedShape } from "../../../primitives/SketchedShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SAVED_PAGE_BOUNDS } from "../DocumentPageGeometry.constants";
import { COLUMN_X } from "../driftLayout.constants";
import { getRegionFromInput } from "../getRegionFromInput";
import { useDriftInk } from "../useDriftInk";
import { KEY, TURN_Y } from "./regionNames.constants";
import type { Input } from "../DocumentRegionDriftCheck.schema";
import type { Side } from "../driftLayout.constants";
import type { ReactNode } from "react";

/** A line from the edge of a region that is hard to find to its name. */
export function RegionLeader({
  input,
  side,
}: Readonly<{ input: Input; side: Side }>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("hairline");
  const stroke = useDriftInk("surface");
  const region = getRegionFromInput(input);
  const x = COLUMN_X[side];
  const startX = x + region.x + region.width / 2;
  const startY = SAVED_PAGE_BOUNDS.y + region.y + region.height;
  const endX = x + KEY.x + KEY.width / 2;
  return (
    <g data-region-leader={side}>
      <SketchedShape
        shape={{
          kind: "path",
          d: `M${startX} ${startY} V${TURN_Y} H${endX} V${KEY.y}`,
        }}
        // A line drawn by hand would miss the edge of a region this small.
        profile={{ ...sketch.shape, roughness: 0 }}
        {...{ stroke, strokeWidth }}
        fill="none"
      />
    </g>
  );
}
