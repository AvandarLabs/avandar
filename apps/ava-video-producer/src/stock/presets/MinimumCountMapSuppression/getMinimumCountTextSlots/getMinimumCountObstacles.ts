import {
  LOCAL_SHEET_BOX,
  MINIMUM_COUNT_CELL_SIZE,
  MINIMUM_COUNT_STROKE_HALF,
  getLocalCellOrigin,
  getPublicTileOrigin,
  type MinimumCountFramePose,
  type MinimumCountObstacle,
  type MinimumCountPoint,
} from "../MinimumCountMapSuppressionTextGeometry";
import type { makePublicCellsFromInput } from "../makePublicCellsFromInput";
import type { Input } from "../MinimumCountMapSuppression.schema";

function _createSegmentQuad(
  start: MinimumCountPoint,
  end: MinimumCountPoint,
  halfStroke: number,
): readonly MinimumCountPoint[] {
  const deltaX = end.x - start.x;
  const deltaY = end.y - start.y;
  const length = Math.hypot(deltaX, deltaY);
  const offsetX = length > 1e-9 ? (-deltaY / length) * halfStroke : 0;
  const offsetY = length > 1e-9 ? (deltaX / length) * halfStroke : 0;
  return [
    { x: start.x + offsetX, y: start.y + offsetY },
    { x: end.x + offsetX, y: end.y + offsetY },
    { x: end.x - offsetX, y: end.y - offsetY },
    { x: start.x - offsetX, y: start.y - offsetY },
  ];
}

function _createSuppressedSymbolObstacles(
  origin: MinimumCountPoint,
): MinimumCountObstacle[] {
  const half = MINIMUM_COUNT_STROKE_HALF;
  const bars: MinimumCountObstacle[] = [70, 80, 90, 100].map((offset) => {
    return {
      shape: "box",
      box: {
        xMin: origin.x + offset - half,
        xMax: origin.x + offset + half,
        yMin: origin.y + 60,
        yMax: origin.y + 84,
      },
      kind: "shape",
    };
  });
  const crossA = _createSegmentQuad(
    { x: origin.x + 68, y: origin.y + 62 },
    { x: origin.x + 102, y: origin.y + 80 },
    half,
  );
  const crossB = _createSegmentQuad(
    { x: origin.x + 102, y: origin.y + 62 },
    { x: origin.x + 68, y: origin.y + 80 },
    half,
  );
  return [
    ...bars,
    { shape: "polygon", points: crossA, kind: "shape" },
    { shape: "polygon", points: crossB, kind: "shape" },
  ];
}

function _createOneShutterObstacles(
  origin: MinimumCountPoint,
  height: number,
): MinimumCountObstacle[] {
  const half = MINIMUM_COUNT_STROKE_HALF;
  const yStart = origin.y + 56;
  const yEnd = yStart + height;
  const crossEnd = origin.y + 58 + (height / 30) * 26;
  return [
    {
      shape: "box",
      box: {
        xMin: origin.x + 174 - half,
        xMax: origin.x + 188 + half,
        yMin: Math.min(yStart, yEnd) - half,
        yMax: Math.max(yStart, yEnd) + half,
      },
      kind: "box",
      motion: "reveal",
    },
    {
      shape: "polygon",
      points: _createSegmentQuad(
        { x: origin.x + 176, y: origin.y + 58 },
        { x: origin.x + 186, y: crossEnd },
        half,
      ),
      kind: "shape",
      motion: "reveal",
    },
    {
      shape: "polygon",
      points: _createSegmentQuad(
        { x: origin.x + 186, y: origin.y + 58 },
        { x: origin.x + 176, y: crossEnd },
        half,
      ),
      kind: "shape",
      motion: "reveal",
    },
  ];
}

/** Returns exact stroked symbol obstacles for one public tile status. */
export function getPublicSymbolObstacles(
  status: ReturnType<typeof makePublicCellsFromInput>[number]["status"],
  origin: MinimumCountPoint,
  emphasisStrokeHalf: number,
): MinimumCountObstacle[] {
  const half = MINIMUM_COUNT_STROKE_HALF;
  if (status === "suppressed") {
    return _createSuppressedSymbolObstacles(origin);
  }
  if (status === "missing") {
    return [
      {
        shape: "box",
        box: {
          xMin: origin.x + 72,
          xMax: origin.x + 98,
          yMin: origin.y + 76 - emphasisStrokeHalf,
          yMax: origin.y + 76 + emphasisStrokeHalf,
        },
        kind: "shape",
      },
    ];
  }
  if (status === "zero") {
    return [
      {
        shape: "circle",
        cx: origin.x + 85,
        cy: origin.y + 76,
        radius: 10 + half,
        kind: "shape",
      },
    ];
  }
  return [];
}

/** Returns box and stroked-X shutter obstacles active at `framePose`. */
export function getMinimumCountShutterObstaclesAtFrame(
  framePose: Readonly<MinimumCountFramePose>,
): MinimumCountObstacle[] {
  return framePose.shutterHeights.flatMap((height, index) => {
    if (Math.abs(height) <= 1e-9) {
      return [];
    }
    return _createOneShutterObstacles(getLocalCellOrigin(index), height);
  });
}

/** Returns local sheet, public tile, and shutter outer obstacles. */
export function getMinimumCountOuterObstacles(
  input: Readonly<Input>,
  timeline: readonly MinimumCountFramePose[],
): MinimumCountObstacle[] {
  const half = MINIMUM_COUNT_STROKE_HALF;
  const localSheet: MinimumCountObstacle = {
    shape: "box",
    box: {
      xMin: LOCAL_SHEET_BOX.x - half,
      xMax: LOCAL_SHEET_BOX.x + LOCAL_SHEET_BOX.width + half,
      yMin: LOCAL_SHEET_BOX.y - half,
      yMax: LOCAL_SHEET_BOX.y + LOCAL_SHEET_BOX.height + half,
    },
    kind: "box",
  };
  const publicTiles: MinimumCountObstacle[] = input.cells.map(
    (_cell, index) => {
      const origin = getPublicTileOrigin(index);
      return {
        shape: "box",
        box: {
          xMin: origin.x - half,
          xMax: origin.x + MINIMUM_COUNT_CELL_SIZE.width + half,
          yMin: origin.y - half,
          yMax: origin.y + MINIMUM_COUNT_CELL_SIZE.height + half,
        },
        kind: "box",
      };
    },
  );
  const shutters = timeline.flatMap(getMinimumCountShutterObstaclesAtFrame);
  return [localSheet, ...publicTiles, ...shutters];
}
