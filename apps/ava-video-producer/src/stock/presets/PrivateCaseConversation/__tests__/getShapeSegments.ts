import { getOrInsertCacheEntry } from "../../../caching/getOrInsertCacheEntry";
import { getSegmentsFromPath, type PathSegment } from "./getSegmentsFromPath";
import type { Attributes } from "../../../../../tests/helpers/SvgPaintAssertions/SvgFrames";

/** The numbers of a tag by their names, 0 for one it does not have. */
export function getNumbersFromAttributes({
  attributes,
  names,
}: Readonly<{ attributes: Attributes; names: readonly string[] }>): number[] {
  return names.map((name) => {
    return Number(attributes[name] ?? 0);
  });
}

function _readShapeSegments({
  tag,
  attributes,
}: Readonly<{ tag: string; attributes: Attributes }>): PathSegment[] {
  if (tag === "path") {
    return getSegmentsFromPath(attributes.d);
  }
  if (tag === "line") {
    const [x1, y1, x2, y2] = getNumbersFromAttributes({
      attributes,
      names: ["x1", "y1", "x2", "y2"],
    });
    return getSegmentsFromPath(`M${x1} ${y1} L${x2} ${y2}`);
  }
  if (tag === "circle") {
    const [x, y, r] = getNumbersFromAttributes({
      attributes,
      names: ["cx", "cy", "r"],
    });
    // The corners of the box around it stand for the whole circle.
    const points = [
      { x: x - r, y: y - r },
      { x: x + r, y: y + r },
    ];
    return r > 0 ? [{ points, isStraight: false }] : [];
  }
  const [x, y, width, height] = getNumbersFromAttributes({
    attributes,
    names: ["x", "y", "width", "height"],
  });
  return width > 0 && height > 0
    ? getSegmentsFromPath(`M${x} ${y} h${width} v${height} h${-width} Z`)
    : [];
}

/** Segments by a tag's attributes, which equal tags share. */
const SHAPE_SEGMENTS = new WeakMap<Attributes, PathSegment[]>();

/** The stretches a `path`, `line`, `circle` or `rect` is made of. */
export function getShapeSegments(
  shape: Readonly<{ tag: string; attributes: Attributes }>,
): readonly PathSegment[] {
  return getOrInsertCacheEntry({
    cache: SHAPE_SEGMENTS,
    key: shape.attributes,
    create: () => {
      return _readShapeSegments(shape);
    },
  });
}
