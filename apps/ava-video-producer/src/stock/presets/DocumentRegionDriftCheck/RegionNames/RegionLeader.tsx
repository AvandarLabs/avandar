import { useCardLineInk } from "../../../primitives/RoomyLabel/useCardLineInk";
import { SketchedShape } from "../../../primitives/SketchedShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SAVED_PAGE_BOUNDS } from "../DocumentPageGeometry.constants";
import { COLUMN_X } from "../driftLayout.constants";
import { getRegionFromInput } from "../getRegionFromInput";
import { KEY, TURN_Y } from "./regionNames.constants";
import type { Input } from "../DocumentRegionDriftCheck.schema";
import type { Side } from "../driftLayout.constants";
import type { ReactNode } from "react";

const PAGE_BOTTOM = SAVED_PAGE_BOUNDS.y + SAVED_PAGE_BOUNDS.height;

/**
 * A line from the edge of a region that is hard to find to its name. It leaves
 * the page on its way, and each part has a color that is seen where it is.
 */
export function RegionLeader({
  input,
  side,
}: Readonly<{ input: Input; side: Side }>): ReactNode {
  const { sketch, text } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("hairline");
  const pageInk = useCardLineInk("surface");
  const region = getRegionFromInput(input);
  const x = COLUMN_X[side];
  const startX = x + region.x + region.width / 2;
  const startY = SAVED_PAGE_BOUNDS.y + region.y + region.height;
  const endX = x + KEY.x + KEY.width / 2;
  const parts = [
    { d: `M${startX} ${startY} V${PAGE_BOTTOM}`, stroke: pageInk },
    {
      d: `M${startX} ${PAGE_BOTTOM} V${TURN_Y} H${endX} V${KEY.y}`,
      stroke: text.graphic.data.color,
    },
    // A region at the very bottom has no page left under it.
  ].slice(startY < PAGE_BOTTOM ? 0 : 1);
  return (
    <g data-region-leader={side}>
      {parts.map(({ d, stroke }) => {
        return (
          <SketchedShape
            key={d}
            shape={{ kind: "path", d }}
            // A line drawn by hand would miss the edge of a region this small.
            profile={{ ...sketch.shape, roughness: 0 }}
            {...{ stroke, strokeWidth }}
            fill="none"
          />
        );
      })}
    </g>
  );
}
