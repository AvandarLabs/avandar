import { prop } from "@avandar/utils";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type { Input } from "./GeometryDetailBudget.schema";

type Options = {
  input: Input;
  theme: ResolvedVideoTheme;
  hasRecursiveSplit: boolean;
};
type Bounds = {
  traceTop: number;
  originalSampleOutset: number;
  simplifiedSampleOutset: number;
  isOriginalUnsupported: boolean;
  isSimplifiedUnsupported: boolean;
};
/** Bounds unset SVG miter joins by4r for the fixed limit4. */
function _getPathOutset(width: number, cap: string): number {
  const radius = width / 2;
  const miter = radius * 4;
  const capOutset = cap === "square" ? radius * Math.SQRT2 : radius;
  return Math.max(miter, capOutset);
}

/** Encloses smooth paths, source vertices and direct legend samples. */
export function getDetailPaintBounds({
  input,
  theme,
  hasRecursiveSplit,
}: Readonly<Options>): Bounds {
  const { stroke, sketch } = theme.semantic;
  const edge = theme.components.Edge;
  const widths = [
    stroke.default,
    stroke.emphasis,
    ...(hasRecursiveSplit ? [2] : []),
  ].map((width) => {
    return width * stroke.scale;
  });
  const outline = Math.max(
    ...widths.map((width) => {
      return _getPathOutset(width, edge.cap);
    }),
  );
  const originalSampleOutset = _getPathOutset(
    stroke.default * stroke.scale,
    "butt",
  );
  const simplifiedSampleOutset = _getPathOutset(
    stroke.emphasis * stroke.scale,
    "butt",
  );
  const isEdgeRough = edge.sketch.roughness > 0 && Math.max(...widths) > 0;
  const isDirectTraceRough =
    sketch.shape.roughness > 0 && stroke.hairline * stroke.scale > 0;
  return {
    traceTop:
      160 +
      Math.min(...input.vertices.map(prop("1"))) * 3.6 -
      Math.max(5, outline, (stroke.hairline * stroke.scale) / 2),
    originalSampleOutset,
    simplifiedSampleOutset,
    isOriginalUnsupported:
      isEdgeRough ||
      isDirectTraceRough ||
      (sketch.shape.roughness > 0 && originalSampleOutset > 0),
    isSimplifiedUnsupported:
      sketch.shape.roughness > 0 && simplifiedSampleOutset > 0,
  };
}
