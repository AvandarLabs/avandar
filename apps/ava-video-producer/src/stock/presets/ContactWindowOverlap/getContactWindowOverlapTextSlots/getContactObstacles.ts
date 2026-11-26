import {
  CONTACT_UNIT_HALF_STROKE,
  type ContactFramePose,
  type ContactThemeMetrics,
} from "../ContactWindowOverlapTextGeometry";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../ContactWindowOverlap.schema";

function _getPersonObstacle(
  rowY: number,
  metrics: Readonly<ContactThemeMetrics>,
): StockObstacleBox {
  const personScale = 28 / 48;
  const personHalf = metrics.personStroke / 2;
  return {
    xMin: 45 + (-10 - personHalf) * personScale,
    xMax: 45 + (10 + personHalf) * personScale,
    yMin: rowY + (-21 - personHalf) * personScale,
    yMax: rowY + (25 + personHalf) * personScale,
  };
}

function _getRecordObstacles(
  record: Readonly<Input["records"][number]>,
  index: number,
  axisEnd: number,
  windowBounds: Readonly<Input["investigationWindow"]>,
  metrics: Readonly<ContactThemeMetrics>,
): StockObstacleBox[] {
  const unit = CONTACT_UNIT_HALF_STROKE;
  const rowY = 215 + index * 45;
  const person = _getPersonObstacle(rowY, metrics);
  if (record.start === null || record.end === null) {
    return [
      person,
      {
        xMin: 300 - unit,
        xMax: 310 + unit,
        yMin: rowY - 8.5 - unit,
        yMax: rowY + 6,
      },
    ];
  }
  const bar: StockObstacleBox = {
    xMin: 280 + (630 * record.start) / axisEnd,
    xMax: 280 + (630 * record.end) / axisEnd,
    yMin: rowY - 7,
    yMax: rowY + 7,
  };
  const overlapStart = Math.max(record.start, windowBounds.start);
  const overlapEnd = Math.min(record.end, windowBounds.end);
  const band: StockObstacleBox[] =
    overlapStart < overlapEnd
      ? [
          {
            xMin: 280 + (630 * overlapStart) / axisEnd - metrics.defaultHalf,
            xMax: 280 + (630 * overlapEnd) / axisEnd + metrics.defaultHalf,
            yMin: rowY - 10 - metrics.defaultHalf,
            yMax: rowY + 10 + metrics.defaultHalf,
          },
        ]
      : [];
  return [person, bar, ...band];
}

/** Returns the stroked bounding box of the venue building ObjectGlyph. */
export function getContactBuildingObstacle(
  metrics: Readonly<ContactThemeMetrics>,
): StockObstacleBox {
  const scale = 44 / 48;
  const half = metrics.defaultHalf;
  return {
    xMin: 480 + (-23 - half) * scale,
    xMax: 480 + (23 + half) * scale,
    yMin: 65 + (-22 - half) * scale,
    yMax: 65 + (21 + half) * scale,
  };
}

/** Returns the stroked box of the horizontal axis line at y = 180. */
export function getContactAxisLineObstacle(): StockObstacleBox {
  const unit = CONTACT_UNIT_HALF_STROKE;
  return {
    xMin: 280,
    xMax: 910,
    yMin: 180 - unit,
    yMax: 180 + unit,
  };
}

/** Returns the four stroked border bars of the descending stencil at a pose. */
export function getContactStencilBorders(
  metrics: Readonly<ContactThemeMetrics>,
  stencilY: number,
): StockObstacleBox[] {
  const unit = CONTACT_UNIT_HALF_STROKE;
  const left = metrics.stencilStartX;
  const right = metrics.stencilEndX;
  const bottom = stencilY + 270;
  return [
    {
      xMin: left - unit,
      xMax: right + unit,
      yMin: stencilY - unit,
      yMax: stencilY + unit,
    },
    {
      xMin: left - unit,
      xMax: right + unit,
      yMin: bottom - unit,
      yMax: bottom + unit,
    },
    {
      xMin: left - unit,
      xMax: left + unit,
      yMin: stencilY - unit,
      yMax: bottom + unit,
    },
    {
      xMin: right - unit,
      xMax: right + unit,
      yMin: stencilY - unit,
      yMax: bottom + unit,
    },
  ];
}

/** Returns person, interval, unknown-mark, and overlap-band obstacles. */
export function getContactRibbonObstacles(
  input: Readonly<Input>,
  metrics: Readonly<ContactThemeMetrics>,
): StockObstacleBox[] {
  return input.records.flatMap((record, index) => {
    return _getRecordObstacles(
      record,
      index,
      input.axis.end,
      input.investigationWindow,
      metrics,
    );
  });
}

/** Returns all stencil border obstacles across visible stencil frames. */
export function getContactStencilObstacles(
  metrics: Readonly<ContactThemeMetrics>,
  poses: readonly ContactFramePose[],
): StockObstacleBox[] {
  return poses.flatMap((pose) => {
    return pose.stencilVisible
      ? getContactStencilBorders(metrics, pose.stencilY)
      : [];
  });
}
