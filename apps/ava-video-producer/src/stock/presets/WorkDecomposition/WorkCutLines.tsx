import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { GUTTER } from "./WorkSlabGeometry.constants";
import type { getWorkPartitionFromInput } from "./getWorkPartitionFromInput";
import type { Input } from "./WorkDecomposition.schema";
import type { WorkSchedule } from "./workScheduleHelpers";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  pieces: ReturnType<typeof getWorkPartitionFromInput>;
  layout: Input["partitionLayout"];
  accent: string;
  schedule: WorkSchedule;
  separation: number;
};

/** A cut in the middle of the gutter that opens around it. */
function _getCutLine({
  piece: { x, y, width, height, shiftX, shiftY },
  isUpright,
  progress,
  separation,
}: Readonly<{
  piece: Props["pieces"][number];
  isUpright: boolean;
  progress: number;
  separation: number;
}>) {
  const past = (GUTTER / 2) * separation;
  const x1 = x + shiftX * separation + (isUpright ? width + past : 0);
  const y1 = y + shiftY * separation + (isUpright ? 0 : height + past);
  return {
    kind: "line",
    x1,
    y1,
    x2: x1 + (isUpright ? 0 : width * progress),
    y2: y1 + (isUpright ? height * progress : 0),
  } as const;
}

/** Each cut across the rest of the slab, which turns into its gutter. */
export function WorkCutLines({
  frame,
  pieces,
  layout,
  accent,
  schedule: { cuts },
  separation,
}: Readonly<Props>): ReactNode {
  const { sketch, stroke } = GraphicThemeHooks.useGraphicTokens();
  const { drawOn } = GraphicThemeHooks.useGraphicMotion();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  if (separation === 1) {
    return undefined;
  }
  return (
    <g opacity={1 - separation}>
      {cuts.map(({ start, end }, index) => {
        if (frame < start) {
          return undefined;
        }
        const piece = pieces[index];
        const isUpright = layout === "strips" || index % 2 === 0;
        const progress = getSteadyProgress({
          frame,
          from: start,
          to: end,
          easing: drawOn.easing,
        });
        return (
          <g key={piece.id} data-cut={index} data-cut-progress={progress}>
            <SteadyShape
              shape={_getCutLine({ piece, isUpright, progress, separation })}
              profile={sketch.shape}
              data-cut-index={index}
              stroke={accent}
              strokeWidth={Math.min(scales.stroke(stroke.default), GUTTER)}
            />
          </g>
        );
      })}
    </g>
  );
}
