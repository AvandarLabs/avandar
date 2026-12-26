import { SketchedShape } from "../../primitives/SketchedShape";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  getMapPointFromPosition,
  RECORD_ROWS,
} from "./getMapPointFromPosition";
import { useMapInk } from "./useMapInk";
import type { Input } from "./LocationUncertaintyBoundary.schema";
import type { ReactNode } from "react";

type Props = {
  location: Input["locations"][number];
  index: number;
  isFocused: boolean;
  accent: string;
};
const CONNECTOR_WIDTH = 0.8;

/**
 * The point given for a record, with a line to its row. The point that is
 * explained is larger, has a ring, and a heavier line.
 */
export function LocationPin({
  location: { id, x, y },
  index,
  isFocused,
  accent,
}: Readonly<Props>): ReactNode {
  const { color, sketch, stroke } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const ink = useMapInk();
  const [cx, cy] = getMapPointFromPosition([x, y]);
  const rowY = RECORD_ROWS.y + 13 + index * RECORD_ROWS.pitch;
  return (
    <g>
      <SteadyShape
        shape={{ kind: "path", d: `M${cx} ${cy} L420 ${rowY} H440` }}
        profile={sketch.shape}
        data-location-connector={id}
        stroke={isFocused ? accent : color.inactive}
        strokeWidth={scales.stroke(
          isFocused ? stroke.default : CONNECTOR_WIDTH,
        )}
      />
      <SketchedShape
        shape={{ kind: "circle", cx, cy, r: isFocused ? 5 : 3 }}
        profile={sketch.shape}
        data-nominal-pin={id}
        fill={isFocused ? accent : ink}
        stroke={isFocused ? ink : "none"}
        strokeWidth={isFocused ? scales.stroke(stroke.default) : 0}
      />
    </g>
  );
}
