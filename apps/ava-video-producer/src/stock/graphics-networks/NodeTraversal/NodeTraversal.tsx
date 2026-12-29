import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import { Eyebrow } from "../../graphics-common/Eyebrow";
import { LEGACY_DISPLAY_COPY } from "../../presets/legacy/legacyDisplayCopy";
import { useTraversalWalk } from "./useTraversalWalk";
import { WalkLayers } from "./WalkLayers";
import type { Props } from "./NodeTraversal.types";
import type { ReactNode } from "react";

/**
 * One authored walk through a directed network, docked hop by hop.
 *
 * Only the start accents before travel. During each hop the trail grows
 * to the next painted perimeter and touches it as the marker docks,
 * which accents one more route occurrence, points the trail with an
 * arrowhead and appends the label to the summary, reserved from the full
 * route from the first frame.
 */
export function NodeTraversal(props: Readonly<Props>): ReactNode {
  const walk = useTraversalWalk(props);
  return (
    <g>
      <Eyebrow
        fit={{
          slotId: "displayCopy.directedTraversal",
          fieldPath: ["displayCopy", "directedTraversal"],
        }}
      >
        {getStockDisplayCopyFromDescriptor({
          descriptor: LEGACY_DISPLAY_COPY["node-traversal"].directedTraversal,
        })}
      </Eyebrow>
      <WalkLayers props={props} walk={walk} />
    </g>
  );
}
