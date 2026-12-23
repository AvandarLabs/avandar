import { SketchedShape } from "../../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BatchFrameShared } from "./BatchFrameShared/BatchFrameShared";
import { type Props as BatchFrameSharedProps } from "./BatchFrameShared/BatchFrameShared.types";
import type { ReactNode } from "react";

type Props = Omit<BatchFrameSharedProps, "isComplete">;
/** The envelope's lid, drawn closed over the seal frames before completion. */
export function EnvelopeSeal({
  batchId,
  x,
  y,
  width,
  frame,
  completeAt,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  return (
    <g data-envelope-seal={batchId}>
      <SketchedShape
        shape={{
          kind: "path",
          d: `M${x} ${y + 20} V${y} H${x + width} V${y + 20}`,
        }}
        profile={tokens.sketch.shape}
        fill="none"
        stroke={accent}
        strokeWidth={scales.stroke(tokens.stroke.default)}
        strokeDasharray={width + 40}
        strokeDashoffset={BatchFrameShared.getSealDashOffset({
          width,
          completeAt,
          frame,
          motion,
        })}
      />
    </g>
  );
}
