import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ServiceEntranceLayout } from "../getServiceAccessLayout/getServiceAccessLayout";
import type { ReactNode } from "react";

type Props = { entrance: ServiceEntranceLayout };

/**
 * The way up to a door and the floor in it, both down to the ground. At a
 * raised door the way up ends before the step, and the gap between them stays
 * empty.
 */
export function ServiceFloor({
  entrance: { id, door, approach },
}: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("default");
  const { left, right, threshold } = door;
  const [foot, top, end] = approach;
  const line = { profile: sketch.shape, stroke: color.line, strokeWidth };
  return (
    <>
      <SteadyShape
        {...line}
        data-access-route={id}
        shape={{
          kind: "path",
          d: `M${foot.x} ${foot.y} L${top.x} ${top.y} H${end.x} V${foot.y}`,
        }}
      />
      <SteadyShape
        {...line}
        data-threshold={id}
        shape={{
          kind: "path",
          d:
            threshold === end.y
              ? `M${left} ${threshold} H${right}`
              : `M${left} ${foot.y} V${threshold} H${right} V${foot.y}`,
        }}
      />
    </>
  );
}
