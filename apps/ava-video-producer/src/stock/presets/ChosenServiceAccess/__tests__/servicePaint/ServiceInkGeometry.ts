import { toRgba } from "@mantine/core";
import { TextContrast } from "../../../../../videoTheme/TextContrast/TextContrast";
import type { ServiceInk } from "./getServiceInkFromMarkup";

type Point = { x: number; y: number };
type Segment = readonly [Point, Point];

/** The room a shape's paint takes. */
export type InkBounds = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};

function _getBounds(ink: readonly ServiceInk[]): InkBounds {
  const corners = ink.flatMap(({ lines, reach }) => {
    return lines.flat().map(({ x, y }) => {
      return {
        left: x - reach,
        right: x + reach,
        top: y - reach,
        bottom: y + reach,
      };
    });
  });
  return corners.reduce(
    (bounds, corner) => {
      return {
        left: Math.min(bounds.left, corner.left),
        right: Math.max(bounds.right, corner.right),
        top: Math.min(bounds.top, corner.top),
        bottom: Math.max(bounds.bottom, corner.bottom),
      };
    },
    { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity },
  );
}

function _getSegments({ lines }: ServiceInk): Segment[] {
  return lines.flatMap((line) => {
    return line.length === 1
      ? [[line[0], line[0]] as const]
      : line.slice(1).map((point, index) => {
          return [line[index], point] as const;
        });
  });
}

function _getPointDistance({
  point,
  segment: [start, end],
}: Readonly<{ point: Point; segment: Segment }>): number {
  const along = { x: end.x - start.x, y: end.y - start.y };
  const length = along.x ** 2 + along.y ** 2;
  const share =
    length === 0
      ? 0
      : ((point.x - start.x) * along.x + (point.y - start.y) * along.y) /
        length;
  const nearest = Math.min(1, Math.max(0, share));
  return Math.hypot(
    point.x - start.x - nearest * along.x,
    point.y - start.y - nearest * along.y,
  );
}

/** On which side of a line a point is. */
function _getSide({
  segment: [start, end],
  point,
}: Readonly<{ segment: Segment; point: Point }>): number {
  return Math.sign(
    (end.x - start.x) * (point.y - start.y) -
      (end.y - start.y) * (point.x - start.x),
  );
}

/** The shortest way from one line to another, and none where they cross. */
function _getSegmentDistance({
  first,
  second,
}: Readonly<{ first: Segment; second: Segment }>): number {
  const isCrossing =
    _getSide({ segment: first, point: second[0] }) *
      _getSide({ segment: first, point: second[1] }) <
      0 &&
    _getSide({ segment: second, point: first[0] }) *
      _getSide({ segment: second, point: first[1] }) <
      0;
  return isCrossing
    ? 0
    : Math.min(
        _getPointDistance({ point: first[0], segment: second }),
        _getPointDistance({ point: first[1], segment: second }),
        _getPointDistance({ point: second[0], segment: first }),
        _getPointDistance({ point: second[1], segment: first }),
      );
}

/** Whether a filled shape covers a point. */
function _isCovering({
  ink,
  point,
}: Readonly<{ ink: ServiceInk; point: Point }>): boolean {
  return (
    ink.fill !== undefined &&
    ink.lines.some((line) => {
      return (
        line.length > 2 &&
        line.reduce((isInside, corner, index) => {
          const other = line[(index + line.length - 1) % line.length];
          const isBetween = corner.y > point.y !== other.y > point.y;
          return isBetween &&
            point.x <
              corner.x +
                ((other.x - corner.x) * (point.y - corner.y)) /
                  (other.y - corner.y)
            ? !isInside
            : isInside;
        }, false)
      );
    })
  );
}

/** The empty room between two painted shapes. None is left below zero. */
function _getClearance({
  first,
  second,
}: Readonly<{ first: ServiceInk; second: ServiceInk }>): number {
  if (
    _isCovering({ ink: first, point: second.lines[0][0] }) ||
    _isCovering({ ink: second, point: first.lines[0][0] })
  ) {
    return -1;
  }
  const others = _getSegments(second);
  return (
    Math.min(
      ..._getSegments(first).flatMap((segment) => {
        return others.map((other) => {
          return _getSegmentDistance({ first: segment, second: other });
        });
      }),
    ) -
    first.reach -
    second.reach
  );
}

/** A colour as it looks at an opacity on an opaque one. */
function _getMixedColor({
  color,
  opacity,
  behind,
}: Readonly<{ color: string; opacity: number; behind: string }>): string {
  const [ink, ground] = [toRgba(color), toRgba(behind)];
  const alpha = ink.a * opacity;
  const channels = (["r", "g", "b"] as const).map((channel) => {
    return Math.round(alpha * ink[channel] + (1 - alpha) * ground[channel])
      .toString(16)
      .padStart(2, "0");
  });
  return `#${channels.join("")}`;
}

/** How far a painted colour stands out from an opaque one, from 1 to 21. */
function _getContrast({
  color,
  opacity = 1,
  behind,
}: Readonly<{ color: string; opacity?: number; behind: string }>): number {
  return TextContrast.getContrastRatioFromColors({
    foreground: _getMixedColor({ color, opacity, behind }),
    background: behind,
  });
}

/** Measures of painted shapes that the access tests share. */
export const ServiceInkGeometry = {
  /** The room that shapes take together, their strokes included. */
  getBounds: _getBounds,
  /** The empty room between two shapes. Zero or less is contact. */
  getClearance: _getClearance,
  /** Whether a filled shape covers a point. */
  isCovering: _isCovering,
  /** A colour as it looks at an opacity on an opaque one. */
  getMixedColor: _getMixedColor,
  /** The contrast of a painted colour with what is behind it. */
  getContrast: _getContrast,
  /** The shortest way from a point to a line. */
  getPointDistance: _getPointDistance,
};
