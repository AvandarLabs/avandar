import { SketchedShape } from "../../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "../BoundedLocationDisplacement.schema";
import type { ReactNode } from "react";

type OffsetPoint = { cx: number; cy: number };
type OffsetVector = { x1: number; y1: number; x2: number; y2: number };

/** Animated local source point, displaced target, and offset vector. */
export type LocalOffsetGeometry = {
  progress: number;
  source: OffsetPoint;
  displaced: OffsetPoint;
  vector: OffsetVector;
};

type Props = {
  location: Input["locations"][number];
  showOriginal: boolean;
  accent: string;
  offset: LocalOffsetGeometry;
};

/** Renders the local source dot, offset vector, and displaced ring. */
export function LocalOffsetShapes({
  location,
  showOriginal,
  accent,
  offset,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <>
      {showOriginal ? (
        <circle
          data-local-original={location.id}
          {...offset.source}
          r={5}
          fill={tokens.color.highlight}
        />
      ) : undefined}
      <SketchedShape
        shape={{ kind: "line", ...offset.vector }}
        profile={tokens.sketch.shape}
        data-local-offset={location.id}
        stroke={accent}
        strokeWidth={scales.stroke(tokens.stroke.default)}
        opacity={offset.progress}
      />
      <SketchedShape
        shape={{ kind: "circle", ...offset.displaced, r: 7 }}
        profile={tokens.sketch.shape}
        fill="none"
        stroke={accent}
        strokeWidth={scales.stroke(tokens.stroke.hairline)}
        opacity={offset.progress}
      />
    </>
  );
}
