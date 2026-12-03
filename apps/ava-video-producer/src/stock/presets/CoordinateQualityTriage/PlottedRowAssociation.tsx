import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getCoordinateTriageSourcePositionFromIndex } from "./getCoordinateTriageGeometryFromInput";
import type { makeCoordinateTriageFromInputAndFrame } from "./makeCoordinateTriageFromInputAndFrame";
import type { ReactNode } from "react";

type Props = {
  row: ReturnType<typeof makeCoordinateTriageFromInputAndFrame>["rows"][number];
  frame: number;
  accent: string;
};
/** Coincident coordinates retain one visible connection to every source key. */
export function PlottedRowAssociation({
  row,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const { stroke, sketch } = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { y } = getCoordinateTriageSourcePositionFromIndex(row.index);
  return (
    <SketchedShape
      data-row-association={row.id}
      shape={{
        kind: "path",
        d: `M${row.targetX} ${row.targetY} L438 ${row.targetY} L438 ${y} L441 ${y}`,
      }}
      profile={sketch.shape}
      fill="none"
      stroke={accent}
      strokeOpacity={atomic.opacity["45"]}
      strokeWidth={shapes.stroke(stroke.hairline)}
      opacity={motion.ramp(frame, row.arrivedAt, motion.chip)}
    />
  );
}
