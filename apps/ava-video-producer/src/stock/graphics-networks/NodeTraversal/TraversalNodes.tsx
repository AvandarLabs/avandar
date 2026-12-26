import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import { Caption } from "../../graphics-common/Caption";
import { LEGACY_DISPLAY_COPY } from "../../presets/legacy/legacyDisplayCopy";
import { getClampedUnitFromValue } from "./getClampedUnitFromValue";
import { CAPTION_CUE } from "./NodeTraversal.constants";
import { TraversalNode } from "./TraversalNode";
import type { TraversalNodesData } from "./NodeTraversal.types";
import type { ReactNode } from "react";

type Props = TraversalNodesData;

/** Renders the traversal nodes layer for NodeTraversal. */
export function TraversalNodes({
  nodes,
  route,
  frame,
  color,
  accent,
  progress,
  motion,
}: Readonly<Props>): ReactNode {
  return (
    <>
      {nodes.map((node, nodeIndex) => {
        const routeIndex = route.indexOf(nodeIndex);
        return (
          <TraversalNode
            key={node.label}
            {...node}
            frame={frame}
            index={nodeIndex}
            accent={routeIndex < 0 ? color.inactive : accent}
            active={
              routeIndex < 0
                ? 0
                : getClampedUnitFromValue(progress - routeIndex + 1)
            }
          />
        );
      })}
      <g opacity={motion.ramp(frame, CAPTION_CUE, motion.sheet)}>
        <Caption
          fit={{
            slotId: "displayCopy.aSelectedPathThroughAConnectedSystem",
            fieldPath: ["displayCopy", "aSelectedPathThroughAConnectedSystem"],
          }}
        >
          {getStockDisplayCopyFromDescriptor({
            descriptor:
              LEGACY_DISPLAY_COPY["node-traversal"]
                .aSelectedPathThroughAConnectedSystem,
          })}
        </Caption>
      </g>
    </>
  );
}
