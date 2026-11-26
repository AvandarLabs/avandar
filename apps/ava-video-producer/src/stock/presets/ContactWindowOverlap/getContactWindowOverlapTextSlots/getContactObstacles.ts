import {
  CONTACT_UNIT_HALF_STROKE,
  type ContactFramePose,
  type ContactThemeMetrics,
} from "../ContactWindowOverlapTextGeometry";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../ContactWindowOverlap.schema";

/** Obstacle box tagged with rough-geometry and motion-curve provenance. */
export type ContactObstacle = StockObstacleBox &
  Readonly<{
    kind: "box" | "shape" | "static";
    isReveal?: boolean;
    isTravel?: boolean;
  }>;

function _tag(
  box: StockObstacleBox,
  kind: ContactObstacle["kind"],
  isReveal = false,
  isTravel = false,
): ContactObstacle {
  return {
    ...box,
    kind,
    ...(isReveal ? { isReveal: true } : {}),
    ...(isTravel ? { isTravel: true } : {}),
  };
}

function _getPersonObstacle(
  rowY: number,
  metrics: Readonly<ContactThemeMetrics>,
): ContactObstacle {
  const personScale = 28 / 48;
  const personHalf = metrics.personStroke / 2;
  return _tag(
    {
      xMin: 45 + (-10 - personHalf) * personScale,
      xMax: 45 + (10 + personHalf) * personScale,
      yMin: rowY + (-21 - personHalf) * personScale,
      yMax: rowY + (25 + personHalf) * personScale,
    },
    "static",
    true,
  );
}

function _getOverlapBandObstacle(
  record: Readonly<Input["records"][number]>,
  rowY: number,
  input: Readonly<Input>,
  metrics: Readonly<ContactThemeMetrics>,
  isVisible: boolean,
): ContactObstacle[] {
  if (!isVisible || record.start === null || record.end === null) {
    return [];
  }
  const overlapStart = Math.max(record.start, input.investigationWindow.start);
  const overlapEnd = Math.min(record.end, input.investigationWindow.end);
  if (overlapStart >= overlapEnd) {
    return [];
  }
  return [
    _tag(
      {
        xMin: 280 + (630 * overlapStart) / input.axis.end - metrics.defaultHalf,
        xMax: 280 + (630 * overlapEnd) / input.axis.end + metrics.defaultHalf,
        yMin: rowY - 10 - metrics.defaultHalf,
        yMax: rowY + 10 + metrics.defaultHalf,
      },
      "box",
      true,
    ),
  ];
}

function _getUnknownMarkObstacle(rowY: number): ContactObstacle {
  const unit = CONTACT_UNIT_HALF_STROKE;
  return _tag(
    {
      xMin: 300 - unit,
      xMax: 310 + unit,
      yMin: rowY - 8.5 - unit,
      yMax: rowY + 6,
    },
    "shape",
    true,
  );
}

function _getRecordPoseObstacles(
  record: Readonly<Input["records"][number]>,
  index: number,
  input: Readonly<Input>,
  metrics: Readonly<ContactThemeMetrics>,
  pose: Readonly<ContactFramePose>,
): ContactObstacle[] {
  if (!pose.ribbonVisible[index]) {
    return [];
  }
  const rowY = 215 + index * 45;
  const person = _getPersonObstacle(rowY, metrics);
  if (record.start === null || record.end === null) {
    return [person, _getUnknownMarkObstacle(rowY)];
  }
  const bar = _tag(
    {
      xMin: 280 + (630 * record.start) / input.axis.end,
      xMax: 280 + (630 * record.end) / input.axis.end,
      yMin: rowY - 7,
      yMax: rowY + 7,
    },
    "static",
    true,
  );
  return [
    person,
    bar,
    ..._getOverlapBandObstacle(
      record,
      rowY,
      input,
      metrics,
      pose.overlapVisible[index],
    ),
  ];
}

function _getStencilBorders(
  metrics: Readonly<ContactThemeMetrics>,
  stencilY: number,
): ContactObstacle[] {
  const unit = CONTACT_UNIT_HALF_STROKE;
  const left = metrics.stencilStartX;
  const right = metrics.stencilEndX;
  const bottom = stencilY + 270;
  const bars: readonly StockObstacleBox[] = [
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
  return bars.map((bar) => {
    return _tag(bar, "box", true, true);
  });
}

/** Returns the stroked bounding box of the venue building ObjectGlyph. */
export function getContactBuildingObstacle(
  metrics: Readonly<ContactThemeMetrics>,
): ContactObstacle {
  const scale = 44 / 48;
  const half = metrics.defaultHalf;
  return _tag(
    {
      xMin: 480 + (-23 - half) * scale,
      xMax: 480 + (23 + half) * scale,
      yMin: 65 + (-22 - half) * scale,
      yMax: 65 + (21 + half) * scale,
    },
    "static",
  );
}

/** Returns the stroked box of the horizontal axis line at y = 180. */
export function getContactAxisLineObstacle(): ContactObstacle {
  const unit = CONTACT_UNIT_HALF_STROKE;
  return _tag(
    {
      xMin: 280,
      xMax: 910,
      yMin: 180 - unit,
      yMax: 180 + unit,
    },
    "shape",
  );
}

/** Returns all static and dynamic obstacles active across a slice of poses. */
export function getContactPoseObstacles(
  input: Readonly<Input>,
  metrics: Readonly<ContactThemeMetrics>,
  poses: readonly ContactFramePose[],
): ContactObstacle[] {
  const staticShapes = [
    getContactBuildingObstacle(metrics),
    getContactAxisLineObstacle(),
  ];
  return [
    ...staticShapes,
    ...poses.flatMap((pose) => {
      const stencil = pose.stencilVisible
        ? _getStencilBorders(metrics, pose.stencilY)
        : [];
      const ribbons = input.records.flatMap((record, index) => {
        return _getRecordPoseObstacles(record, index, input, metrics, pose);
      });
      return [...stencil, ...ribbons];
    }),
  ];
}
