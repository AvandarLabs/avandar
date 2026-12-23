import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import { Caption } from "../../graphics-common/Caption";
import { LEGACY_DISPLAY_COPY } from "../../presets/legacy/legacyDisplayCopy";
import { CAPTION_CUE } from "./NodeTraversal.constants";
import { TraversalNode } from "./TraversalNode";
import type { TraversalNodesData } from "./NodeTraversal.types";
import type { ReactNode } from "react";

type Props = TraversalNodesData;

/** Every authored node, accented only once the walk has docked on it. */
export function TraversalNodes({
  nodes,
  labels,
  frame,
  color,
  accent,
  visitedIndices,
  motion,
}: Readonly<Props>): ReactNode {
  return (
    <>
      {nodes.map((node, nodeIndex) => {
        const visited = visitedIndices.has(nodeIndex);
        return (
          <TraversalNode
            // A node's identity is its index: routes and edges name it so.
            // react-doctor-disable-next-line no-array-index-as-key
            key={nodeIndex}
            {...node}
            frame={frame}
            index={nodeIndex}
            placement={labels[nodeIndex]}
            accent={visited ? accent : color.inactive}
            active={visited ? 1 : 0}
            visited={visited}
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
