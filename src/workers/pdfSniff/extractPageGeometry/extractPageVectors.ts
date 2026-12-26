import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import type { BBox, PathMark, PathPoint, RuleSegment } from "../pdfSniff.types";
import type { PDFPageProxy } from "pdfjs-dist";

/**
 * A rule thinner than this many points is treated as a line rather than a
 * filled shape. Journal tables draw rules at 0.5 to 1.5 points; a filled
 * header band is typically 8 points or more.
 */
const MAX_RULE_THICKNESS = 3;

/** A segment shorter than this is noise, not a table rule. */
const MIN_RULE_LENGTH = 8;

/**
 * Sub-operators inside a `constructPath` operator-list entry, encoding a
 * flattened path as `[op, ...coords, op, ...coords, ...]`.
 *
 * This numbering is NOT part of pdfjs-dist's public API: it is an internal
 * enum (named `DrawOPS` in the pdfjs-dist 6.2.108 bundle) used only to pack
 * path data inside operator-list args, and it is not exported from the
 * package. There is no supported way to obtain it, so the values below were
 * read directly out of
 * `node_modules/pdfjs-dist/legacy/build/pdf.mjs` for this pinned version and
 * cross-checked by dumping a real operator list. If a future pdfjs-dist
 * upgrade renumbers or restructures this, the rule extraction below will
 * silently stop finding rules, so re-verify this mapping against the new
 * bundle when upgrading.
 */
const DRAW_OPS = {
  moveTo: 0,
  lineTo: 1,
  curveTo: 2,
  quadraticCurveTo: 3,
  closePath: 4,
} as const;

/** Stop collecting marks past this many so a vector map cannot blow memory. */
const MAX_MARKS_PER_PAGE = 2500;

/** Paths covering this much of the page are clips or backgrounds, not marks. */
const PAGE_COVER_FRACTION = 0.8;

const FILL_PAINT = new Set<number>([
  pdfjs.OPS.fill,
  pdfjs.OPS.eoFill,
  pdfjs.OPS.fillStroke,
  pdfjs.OPS.eoFillStroke,
  pdfjs.OPS.closeFillStroke,
  pdfjs.OPS.closeEOFillStroke,
]);

/** Extracted axis-aligned rules and vector marks for one PDF page. */
export type PathGeometry = {
  rules: RuleSegment[];
  marks: PathMark[];
  marksTruncated: boolean;
};

type MarkBuffer = {
  points: PathPoint[];
  closed: boolean;
};

type PathWalkState = {
  index: number;
  currentX: number;
  currentY: number;
  startX: number;
  startY: number;
  buffer: MarkBuffer;
};

type PathWalkOptions = {
  geometry: PathGeometry;
  pathData: ArrayLike<number>;
  isFilled: boolean;
  pageWidth: number;
  pageHeight: number;
};

function _markBBox(points: readonly PathPoint[]): BBox {
  return [
    Math.min(
      ...points.map((point) => {
        return point.x;
      }),
    ),
    Math.min(
      ...points.map((point) => {
        return point.y;
      }),
    ),
    Math.max(
      ...points.map((point) => {
        return point.x;
      }),
    ),
    Math.max(
      ...points.map((point) => {
        return point.y;
      }),
    ),
  ];
}

function _centerOnPage({
  bbox,
  pageWidth,
  pageHeight,
}: {
  bbox: BBox;
  pageWidth: number;
  pageHeight: number;
}): boolean {
  const centerX = (bbox[0] + bbox[2]) / 2;
  const centerY = (bbox[1] + bbox[3]) / 2;
  return (
    centerX >= 0 &&
    centerX <= pageWidth &&
    centerY >= 0 &&
    centerY <= pageHeight
  );
}

function _coversPage({
  bbox,
  pageWidth,
  pageHeight,
}: {
  bbox: BBox;
  pageWidth: number;
  pageHeight: number;
}): boolean {
  const width = Math.max(0, bbox[2] - bbox[0]);
  const height = Math.max(0, bbox[3] - bbox[1]);
  return width * height >= PAGE_COVER_FRACTION * pageWidth * pageHeight;
}

type FlushMarkOptions = {
  geometry: PathGeometry;
  buffer: MarkBuffer;
  isFilled: boolean;
  pageWidth: number;
  pageHeight: number;
};

function _flushMark({
  geometry,
  buffer,
  isFilled,
  pageWidth,
  pageHeight,
}: FlushMarkOptions): void {
  if (buffer.points.length < 2) {
    return;
  }
  if (geometry.marks.length >= MAX_MARKS_PER_PAGE) {
    geometry.marksTruncated = true;
    return;
  }
  const bbox = _markBBox(buffer.points);
  if (
    !_centerOnPage({ bbox, pageWidth, pageHeight }) ||
    _coversPage({ bbox, pageWidth, pageHeight })
  ) {
    return;
  }
  geometry.marks.push({
    kind: buffer.closed ? "closed" : "polyline",
    points: buffer.points,
    bbox,
    isFilled,
    fill: null,
  });
}

function _emptyBuffer(): MarkBuffer {
  return { points: [], closed: false };
}

type PushIfAxisAlignedOptions = {
  rules: RuleSegment[];
  x0: number;
  y0: number;
  x1: number;
  y1: number;
};

function _pushIfAxisAligned({
  rules,
  x0,
  y0,
  x1,
  y1,
}: PushIfAxisAlignedOptions): void {
  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);

  if (dy <= MAX_RULE_THICKNESS && dx >= MIN_RULE_LENGTH) {
    rules.push({
      orientation: "horizontal",
      position: (y0 + y1) / 2,
      span: [Math.min(x0, x1), Math.max(x0, x1)],
    });
    return;
  }
  if (dx <= MAX_RULE_THICKNESS && dy >= MIN_RULE_LENGTH) {
    rules.push({
      orientation: "vertical",
      position: (x0 + x1) / 2,
      span: [Math.min(y0, y1), Math.max(y0, y1)],
    });
  }
}

function _stepMoveTo({
  state,
  options,
}: {
  state: PathWalkState;
  options: PathWalkOptions;
}): void {
  const { geometry, pathData, isFilled, pageWidth, pageHeight } = options;
  _flushMark({
    geometry,
    buffer: state.buffer,
    isFilled,
    pageWidth,
    pageHeight,
  });
  state.buffer = _emptyBuffer();
  state.currentX = pathData[state.index] ?? 0;
  state.currentY = pathData[state.index + 1] ?? 0;
  state.index += 2;
  state.startX = state.currentX;
  state.startY = state.currentY;
  state.buffer.points.push({ x: state.currentX, y: state.currentY });
}

function _stepLineTo({
  state,
  options,
}: {
  state: PathWalkState;
  options: PathWalkOptions;
}): void {
  const { geometry, pathData } = options;
  const nextX = pathData[state.index] ?? 0;
  const nextY = pathData[state.index + 1] ?? 0;
  state.index += 2;
  _pushIfAxisAligned({
    rules: geometry.rules,
    x0: state.currentX,
    y0: state.currentY,
    x1: nextX,
    y1: nextY,
  });
  state.currentX = nextX;
  state.currentY = nextY;
  state.buffer.points.push({ x: state.currentX, y: state.currentY });
}

function _stepConstructPath({
  state,
  op,
  options,
}: {
  state: PathWalkState;
  op: number | undefined;
  options: PathWalkOptions;
}): boolean {
  const { geometry, pathData } = options;

  if (op === DRAW_OPS.moveTo) {
    _stepMoveTo({ state, options });
    return true;
  }
  if (op === DRAW_OPS.lineTo) {
    _stepLineTo({ state, options });
    return true;
  }
  if (op === DRAW_OPS.curveTo || op === DRAW_OPS.quadraticCurveTo) {
    // Keep the endpoint so a marker circle still has a bbox centre.
    state.index += op === DRAW_OPS.curveTo ? 6 : 4;
    state.currentX = pathData[state.index - 2] ?? state.currentX;
    state.currentY = pathData[state.index - 1] ?? state.currentY;
    state.buffer.points.push({ x: state.currentX, y: state.currentY });
    return true;
  }
  if (op === DRAW_OPS.closePath) {
    _pushIfAxisAligned({
      rules: geometry.rules,
      x0: state.currentX,
      y0: state.currentY,
      x1: state.startX,
      y1: state.startY,
    });
    state.currentX = state.startX;
    state.currentY = state.startY;
    state.buffer.closed = true;
    return true;
  }
  // An op code we don't recognise means our reading of the coordinate
  // layout may already be off; stop walking this path rather than
  // risk misinterpreting the remaining coordinates as op codes.
  return false;
}

function _walkConstructPath(options: PathWalkOptions): void {
  const { geometry, pathData, isFilled, pageWidth, pageHeight } = options;
  const state: PathWalkState = {
    index: 0,
    currentX: 0,
    currentY: 0,
    startX: 0,
    startY: 0,
    buffer: _emptyBuffer(),
  };

  /* oxlint-disable-next-line avandar/require-imperative-reason --
     Each operator consumes a variable number of operands */
  while (state.index < pathData.length) {
    const op = pathData[state.index];
    state.index += 1;
    if (!_stepConstructPath({ state, op, options })) {
      break;
    }
  }
  _flushMark({
    geometry,
    buffer: state.buffer,
    isFilled,
    pageWidth,
    pageHeight,
  });
}

/**
 * Walks the page's operator list and pulls out axis-aligned rules and the
 * vector marks that rules discard.
 *
 * This is the lattice signal's raw input, and it is why we do not need
 * computer vision: Camelot rasterizes the page and runs OpenCV morphology to
 * rediscover lines the generator already told us about, whereas we read the
 * original vector geometry straight out of the content stream.
 *
 * Both stroked paths and thin filled rectangles count, because generators
 * differ in which they emit for a table rule. In pdfjs-dist 6.x there is no
 * separate `constructPath` sub-op for rectangles: `re` (rectangle) operators
 * are expanded into a moveTo/lineTo/lineTo/lineTo/closePath path before they
 * ever reach the operator list, so a plain path walk that treats every
 * segment (including the implicit closing segment) as a candidate rule
 * naturally covers both stroked rules and thin filled rectangles, with no
 * separate rectangle-specific branch needed.
 */
export async function extractPageVectors(
  page: PDFPageProxy,
): Promise<PathGeometry> {
  const viewport = page.getViewport({ scale: 1, rotation: page.rotate });
  const operatorList = await page.getOperatorList();
  const geometry: PathGeometry = {
    rules: [],
    marks: [],
    marksTruncated: false,
  };

  operatorList.fnArray.forEach((fn, index) => {
    if (fn !== pdfjs.OPS.constructPath) {
      return;
    }
    // Operator-list args for `constructPath` are `[paintOp, dataHolder,
    // minMax]`: the sub-operator that paints the path (fill/stroke/etc.), a
    // one-element array whose single entry is a flat array-like of
    // `DRAW_OPS` op codes interleaved with coordinates, and the path's
    // axis-aligned bounding box. We only need the flat coordinate data.
    const args = operatorList.argsArray[index] as
      | [number, [ArrayLike<number>], ArrayLike<number>]
      | undefined;
    if (!args) {
      return;
    }
    const [paintOp, [pathData]] = args;
    _walkConstructPath({
      geometry,
      pathData,
      isFilled: FILL_PAINT.has(paintOp),
      pageWidth: viewport.width,
      pageHeight: viewport.height,
    });
  });

  return geometry;
}
