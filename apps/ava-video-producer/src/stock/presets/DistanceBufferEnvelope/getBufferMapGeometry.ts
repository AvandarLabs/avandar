import { getChartMotionProgressBounds } from "../legacy/getChartCounterRange";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type { Input } from "./DistanceBufferEnvelope.schema";

/** A source coordinate in the authored map plane. */
export function getBufferMapPoint(
  point: Readonly<{ x: number; y: number }>,
): Readonly<{ cx: number; cy: number }> {
  return { cx: 48 + point.x * 3.6, cy: 190 + point.y * 3.6 };
}
/** The fixed envelope shared by the compass and text clearance. */
export function getBufferMapCircle(
  input: Input,
): Readonly<{ center: Readonly<{ cx: number; cy: number }>; radius: number }> {
  return {
    center: getBufferMapPoint(input.origin),
    radius: input.radiusUnits * 3.6,
  };
}
/** Bounds every fixed map mark and the full compass/ruler state envelope. */
export function getBufferMapBounds(
  input: Input,
  theme: ResolvedVideoTheme,
): Readonly<{ left: number; right: number; top: number; bottom: number }> {
  const { center, radius } = getBufferMapCircle(input);
  const hairline =
    (theme.semantic.stroke.hairline * theme.semantic.stroke.scale) / 2;
  const outline =
    (theme.semantic.stroke.default * theme.semantic.stroke.scale) / 2;
  const source = _getSourceBounds(input, hairline);
  const ruler = getChartMotionProgressBounds(theme, "reveal");
  return {
    left: Math.min(
      40 - hairline,
      center.cx - radius - outline,
      center.cx - 6,
      center.cx + radius * ruler.minimum - outline,
      source.left,
    ),
    right: Math.max(
      416 + hairline,
      center.cx + radius + outline,
      center.cx + 6,
      center.cx + radius * ruler.maximum + outline,
      source.right,
    ),
    top: Math.min(
      182 - hairline,
      center.cy - radius - outline,
      center.cy - 6,
      source.top,
    ),
    bottom: Math.max(
      558 + hairline,
      center.cy + radius + outline,
      center.cy + 6,
      source.bottom,
    ),
  };
}

function _getSourceBounds(
  input: Input,
  hairline: number,
): Readonly<{ left: number; right: number; top: number; bottom: number }> {
  const points = input.locations.map((location) => {
    return getBufferMapPoint(location);
  });
  return {
    left: Math.min(
      ...points.map((point) => {
        return point.cx - 5 - hairline;
      }),
    ),
    right: Math.max(
      ...points.map((point) => {
        return point.cx + 5 + hairline;
      }),
    ),
    top: Math.min(
      ...points.map((point) => {
        return point.cy - 5 - hairline;
      }),
    ),
    bottom: Math.max(
      ...points.map((point) => {
        return point.cy + 5 + hairline;
      }),
    ),
  };
}

/** Final result-token center, shared by layout and the transfer path. */
export function getBufferResultPoint(
  ledgerIndex: number,
): Readonly<{ x: number; y: number }> {
  return { x: 700, y: 278 + ledgerIndex * 48 };
}
