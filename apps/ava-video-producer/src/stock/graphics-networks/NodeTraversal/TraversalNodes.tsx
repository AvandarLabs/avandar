import { CircleNode } from "../../graphics-common/CircleNode/CircleNode";
import { getNodeTraversalSingleLineSlot } from "../../presets/NodeTraversal/getNodeTraversalSingleLineSlot";
import { getClampedUnitFromValue } from "./getClampedUnitFromValue";
import { TraversalCaption } from "./TraversalCaption";
import type {
  SingleLineTextSlot,
  TextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { TraversalNodesData } from "./NodeTraversal.types";
import type { ReactNode } from "react";

type Props = TraversalNodesData;

function _getNodeTextSlots(
  options: Readonly<{
    textSlots: readonly TextSlot[];
    index: number;
    hasDetail: boolean;
  }>,
): { label: SingleLineTextSlot; detail?: SingleLineTextSlot } {
  const { textSlots, index, hasDetail } = options;
  return {
    label: getNodeTraversalSingleLineSlot(textSlots, `nodes.${index}.label`),
    detail: hasDetail
      ? getNodeTraversalSingleLineSlot(textSlots, `nodes.${index}.detail`)
      : undefined,
  };
}

/** Renders the traversal nodes layer for NodeTraversal. */
export function TraversalNodes({
  nodes,
  route,
  textSlots,
  frame,
  color,
  accent,
  progress,
  motion,
}: Readonly<Props>): ReactNode {
  return (
    <>
      {nodes.map((node, index) => {
        const routeIndex = route.indexOf(index);
        return (
          <CircleNode
            key={node.label}
            textSlots={_getNodeTextSlots({
              textSlots,
              index,
              hasDetail: node.detail !== undefined,
            })}
            {...node}
            frame={frame}
            index={index}
            accent={routeIndex < 0 ? color.inactive : accent}
            active={
              routeIndex < 0
                ? 0
                : getClampedUnitFromValue(progress - routeIndex + 1)
            }
            size="lg"
          />
        );
      })}
      <TraversalCaption frame={frame} motion={motion} textSlots={textSlots} />
    </>
  );
}
