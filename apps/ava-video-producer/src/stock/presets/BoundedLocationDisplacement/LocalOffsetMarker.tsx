import { Motion } from "../../../motion";
import { Text } from "../../graphics-common/Text";
import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { StockTextRectangle } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./BoundedLocationDisplacement.schema";
import type { ReactNode } from "react";

type OffsetPoint = { cx: number; cy: number };
type OffsetVector = { x1: number; y1: number; x2: number; y2: number };
type OffsetGeometry = {
  progress: number;
  source: OffsetPoint;
  displaced: OffsetPoint;
  vector: OffsetVector;
};

/** Inputs for getOffsetGeometry. */
type GetOffsetGeometryArguments = Pick<Props, "location" | "frame"> & {
  motion: VideoMotion;
};

type Props = {
  location: Input["locations"][number];
  index: number;
  mapInterior: StockTextRectangle;
  showOriginal: boolean;
  frame: number;
  accent: string;
};
function _getOffsetGeometry({
  location,
  frame,
  motion,
}: Readonly<GetOffsetGeometryArguments>): OffsetGeometry {
  const progress = motion.ramp(
    frame,
    13,
    motion.scale(57),
    motion.travel.easing,
  );
  const source = { cx: 60 + location.x * 3.2, cy: 180 + location.y * 2.2 };
  const displaced = {
    cx: 60 + (location.x + location.offsetX) * 3.2,
    cy: 180 + (location.y + location.offsetY) * 2.2,
  };
  const vector = {
    x1: source.cx,
    y1: source.cy,
    x2: Motion.mix({ t: progress, from: source.cx, to: displaced.cx }),
    y2: Motion.mix({ t: progress, from: source.cy, to: displaced.cy }),
  };
  return { progress, source, displaced, vector };
}
function _getIndexFit({
  index,
  bounds,
}: Readonly<{ index: number; bounds: StockTextRectangle }>) {
  return {
    slotId: `locations.${index}.localIndex`,
    fieldPath: ["locations", index],
    bounds,
  };
}

/** Bounded vector and source identity remain inside the retained local map. */
export function LocalOffsetMarker(props: Readonly<Props>): ReactNode {
  const { location, index, mapInterior, showOriginal, frame, accent } = props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const offset = _getOffsetGeometry({ location, frame, motion });
  return (
    <g>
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
      {/* The index stays beside the settled marker as the vector appears. */}
      <Text
        x={offset.displaced.cx}
        y={offset.displaced.cy + 4}
        role="data"
        fit={_getIndexFit({ index, bounds: mapInterior })}
      >
        {index + 1}
      </Text>
    </g>
  );
}
