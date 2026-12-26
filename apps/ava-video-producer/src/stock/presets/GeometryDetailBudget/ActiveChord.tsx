import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getPlotPointFromVertex } from "./getPlotPointFromVertex";
import type { Input } from "./GeometryDetailBudget.schema";
import type { DetailTest } from "./getDetailStateFromInput";
import type { ReactNode } from "react";

type Props = Pick<Input, "vertices"> & { test: DetailTest };

/** The dashes stand on a strip this much wider, so no other line fills them. */
const GAP_AROUND = 1.5;

/** The straight line that would stand for a stretch of the original one. */
export function ActiveChord({
  vertices,
  test: { start, end, farthest },
}: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const width = useCappedStroke("default");
  const from = getPlotPointFromVertex(vertices[start]);
  const to = getPlotPointFromVertex(vertices[end]);
  const line = {
    shape: { kind: "line", x1: from.x, y1: from.y, x2: to.x, y2: to.y },
    profile: sketch.shape,
  } as const;
  return (
    <>
      <SteadyShape
        {...line}
        stroke={color.ground}
        strokeWidth={width + GAP_AROUND}
      />
      <SteadyShape
        {...line}
        data-recursion-chord="active"
        data-active-segment={`${start}:${end}`}
        data-farthest-index={farthest}
        stroke={color.highlight}
        strokeDasharray={atomic.dash.wide.join(" ")}
        strokeWidth={width}
      />
    </>
  );
}
