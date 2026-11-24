import { SketchedShape } from "../../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ByteTransferGeometry as geometry } from "../ByteTransferGeometry";
import type { ReactNode } from "react";

/** Inputs used by RetryCaptionLink for its parent scene. */
type Props = { captionX: number; checkpoint: number };

/** Connects RetryCheckpoint caption paint to its acknowledged byte. */
export function RetryCaptionLink({
  captionX,
  checkpoint,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <>
      <SketchedShape
        shape={{
          kind: "path",
          d: `M${captionX} ${geometry.linkY} H${checkpoint} V${geometry.linkEndY}`,
        }}
        profile={tokens.sketch.shape}
        data-retry-caption-link="true"
        stroke={tokens.color.highlight}
        strokeWidth={scales.stroke(tokens.stroke.outline)}
        fill="none"
      />
      <circle
        cx={checkpoint}
        cy={geometry.linkEndY}
        r={2}
        fill={tokens.color.highlight}
      />
    </>
  );
}
