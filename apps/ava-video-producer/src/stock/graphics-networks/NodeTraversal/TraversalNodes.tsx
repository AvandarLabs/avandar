import { Caption } from "../../graphics-common/Caption";
import { CircleNode } from "../../graphics-common/CircleNode/CircleNode";
import { getNodeTraversalSingleLineSlot } from "../../presets/NodeTraversal/getNodeTraversalSingleLineSlot";
import { getClampedUnitFromValue } from "./getClampedUnitFromValue";
import { CAPTION_CUE } from "./NodeTraversal.constants";
import type { TraversalNodesData } from "./NodeTraversal.types";
import type { ReactNode } from "react";

type Props = TraversalNodesData;

/** Renders the traversal nodes layer for NodeTraversal. */
export function TraversalNodes(options: Readonly<Props>): ReactNode {
  return (
    <>
      {options.nodes.map((node, i) => {
        const routeIndex = options.route.indexOf(i);
        return (
          <CircleNode
            key={node.label}
            textSlots={{
              label: getNodeTraversalSingleLineSlot(
                options.textSlots,
                `nodes.${i}.label`,
              ),
              detail:
                node.detail === undefined
                  ? undefined
                  : getNodeTraversalSingleLineSlot(
                      options.textSlots,
                      `nodes.${i}.detail`,
                    ),
            }}
            {...node}
            frame={options.frame}
            index={i}
            accent={routeIndex < 0 ? options.color.inactive : options.accent}
            active={
              routeIndex < 0
                ? 0
                : getClampedUnitFromValue(options.progress - routeIndex + 1)
            }
            size="lg"
          />
        );
      })}
      {_renderCaption(options)}
    </>
  );
}

function _renderCaption(options: Readonly<Props>): ReactNode {
  return (
    <g
      opacity={options.motion.ramp(
        options.frame,
        CAPTION_CUE,
        options.motion.sheet,
      )}
    >
      <Caption
        slotContext={getNodeTraversalSingleLineSlot(
          options.textSlots,
          "caption.aSelectedPathThroughAConnectedSystem",
        )}
      >
        {
          getNodeTraversalSingleLineSlot(
            options.textSlots,
            "caption.aSelectedPathThroughAConnectedSystem",
          ).text
        }
      </Caption>
    </g>
  );
}
