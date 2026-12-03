import {
  SESSION_UNIT_HALF_STROKE,
  type SessionFramePose,
  type SessionMotionKind,
  type SessionThemeMetrics,
} from "../VaccinationSessionBalanceTextGeometry";
import {
  createSessionSegmentObstacle,
  type SessionObstacle,
} from "./clearSessionObstacleBands";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";

const NO_MOTION: readonly SessionMotionKind[] = [];
const ENTRANCE_MOTION: readonly SessionMotionKind[] = ["entrance"];
const REVEAL_MOTION: readonly SessionMotionKind[] = ["reveal"];
const REVEAL_AND_TRAVEL: readonly SessionMotionKind[] = ["reveal", "travel"];

function _getRectEdges(
  x: number,
  y: number,
  width: number,
  height: number,
  half: number,
): SessionObstacle[] {
  const boxes: StockObstacleBox[] = [
    { xMin: x - half, xMax: x + width + half, yMin: y - half, yMax: y + half },
    {
      xMin: x - half,
      xMax: x + width + half,
      yMin: y + height - half,
      yMax: y + height + half,
    },
    { xMin: x - half, xMax: x + half, yMin: y - half, yMax: y + height + half },
    {
      xMin: x + width - half,
      xMax: x + width + half,
      yMin: y - half,
      yMax: y + height + half,
    },
  ];
  return boxes.map((box) => {
    return { shape: "box", box, kind: "box", motions: NO_MOTION };
  });
}

function _getTrayEdges(top: number, bottom: number): SessionObstacle[] {
  const half = SESSION_UNIT_HALF_STROKE;
  const boxes: StockObstacleBox[] = [
    { xMin: 690 - half, xMax: 690 + half, yMin: top, yMax: bottom + half },
    { xMin: 930 - half, xMax: 930 + half, yMin: top, yMax: bottom + half },
    {
      xMin: 690 - half,
      xMax: 930 + half,
      yMin: bottom - half,
      yMax: bottom + half,
    },
  ];
  return boxes.map((box) => {
    return { shape: "box", box, kind: "shape", motions: NO_MOTION };
  });
}

function _createPersonGlyphObstacle(
  recipientIndex: number,
  metrics: Readonly<SessionThemeMetrics>,
  motions: readonly SessionMotionKind[],
): SessionObstacle {
  const scale = 30 / 48;
  const padX = (10 + metrics.personStrokeHalf) * scale;
  const padTop = (21 + metrics.personStrokeHalf) * scale;
  const padBottom = (25 + metrics.personStrokeHalf) * scale;
  const glyphX = 310 + (recipientIndex % 2) * 185;
  const glyphY = 200 + Math.floor(recipientIndex / 2) * 90;
  return {
    shape: "box",
    box: {
      xMin: glyphX - padX,
      xMax: glyphX + padX,
      yMin: glyphY - padTop,
      yMax: glyphY + padBottom,
    },
    kind: "static",
    motions,
  };
}

function _getDoseObstaclesForPose(
  pose: Readonly<SessionFramePose>,
): SessionObstacle[] {
  return pose.doses.flatMap((dose) => {
    if (!dose.visible) {
      return [];
    }
    const motions =
      Math.abs(dose.progress) > 1e-9 ? REVEAL_AND_TRAVEL : REVEAL_MOTION;
    return [
      {
        shape: "box",
        box: {
          xMin: dose.x,
          xMax: dose.x + 11,
          yMin: dose.y,
          yMax: dose.y + 16,
        },
        kind: "static",
        motions,
      },
    ];
  });
}

function _getPoseKey(pose: Readonly<SessionFramePose>): string {
  const dosePart = pose.doses
    .map((dose) => {
      return dose.visible
        ? `${dose.x.toFixed(3)},${dose.y.toFixed(3)},${Math.abs(dose.progress) > 1e-9 ? 1 : 0}`
        : "0";
    })
    .join(";");
  const recipientPart = pose.recipientVisible
    .map((visible) => {
      return visible ? "1" : "0";
    })
    .join("");
  return `${pose.lidX.toFixed(3)},${pose.lidY.toFixed(3)},${Math.abs(pose.lidProgress) > 1e-9 ? 1 : 0}|${recipientPart}|${dosePart}`;
}

function _getStaticOuterFurniture(
  metrics: Readonly<SessionThemeMetrics>,
): SessionObstacle[] {
  const carrierBody: SessionObstacle = {
    shape: "box",
    box: {
      xMin: 35 - metrics.emphasisHalf,
      xMax: 245 + metrics.emphasisHalf,
      yMin: 195,
      yMax: 430 + metrics.emphasisHalf,
    },
    kind: "shape",
    motions: NO_MOTION,
  };
  return [
    carrierBody,
    ..._getTrayEdges(205, 280),
    ..._getTrayEdges(385, 460),
    ..._getRectEdges(280, 180, 375, 290, SESSION_UNIT_HALF_STROKE),
  ];
}

/**
 * Returns deduplicated static and per-pose non-text obstacles for headings
 * and totals outside the rounded session container.
 */
export function getSessionOuterObstacles(
  timeline: readonly SessionFramePose[],
  metrics: Readonly<SessionThemeMetrics>,
  totalsOnly: boolean,
): SessionObstacle[] {
  const activePoses = totalsOnly
    ? timeline.filter((pose) => {
        return pose.totalsVisible;
      })
    : timeline;
  const seenKeys = new Set<string>();
  const dynamicObstacles = activePoses.flatMap((pose) => {
    const key = _getPoseKey(pose);
    if (seenKeys.has(key)) {
      return [];
    }
    seenKeys.add(key);
    const lidObstacles = createSessionSegmentObstacle({
      start: { x: 35, y: 195 },
      end: { x: pose.lidX, y: pose.lidY },
      halfStroke: metrics.heavyHalf,
      kind: "shape",
      motions: Math.abs(pose.lidProgress) > 1e-9 ? ENTRANCE_MOTION : NO_MOTION,
    });
    const personObstacles = pose.recipientVisible.flatMap((visible, index) => {
      return visible
        ? [_createPersonGlyphObstacle(index, metrics, REVEAL_MOTION)]
        : [];
    });
    return [
      ...lidObstacles,
      ...personObstacles,
      ..._getDoseObstaclesForPose(pose),
    ];
  });
  return [..._getStaticOuterFurniture(metrics), ...dynamicObstacles];
}

/**
 * Returns person-glyph and visible-dose obstacles for recipient `index` inside
 * the session container across all frames where it is visible.
 */
export function getSessionRecipientObstacles(
  timeline: readonly SessionFramePose[],
  recipientIndex: number,
  metrics: Readonly<SessionThemeMetrics>,
): SessionObstacle[] {
  const activePoses = timeline.filter((pose) => {
    return pose.recipientVisible[recipientIndex];
  });
  const seenKeys = new Set<string>();
  return activePoses.flatMap((pose) => {
    const key = _getPoseKey(pose);
    if (seenKeys.has(key)) {
      return [];
    }
    seenKeys.add(key);
    const personObstacles = pose.recipientVisible.flatMap((visible, index) => {
      if (!visible) {
        return [];
      }
      const motions = index === recipientIndex ? NO_MOTION : REVEAL_MOTION;
      return [_createPersonGlyphObstacle(index, metrics, motions)];
    });
    return [...personObstacles, ..._getDoseObstaclesForPose(pose)];
  });
}
