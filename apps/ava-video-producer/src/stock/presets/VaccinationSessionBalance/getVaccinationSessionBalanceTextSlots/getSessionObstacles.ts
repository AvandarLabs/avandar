import {
  SESSION_UNIT_HALF_STROKE,
  type SessionFramePose,
  type SessionThemeMetrics,
} from "../VaccinationSessionBalanceTextGeometry";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";

function _getRectEdges(
  x: number,
  y: number,
  width: number,
  height: number,
  half: number,
): StockObstacleBox[] {
  return [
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
}

function _getTrayEdges(top: number, bottom: number): StockObstacleBox[] {
  const half = SESSION_UNIT_HALF_STROKE;
  return [
    { xMin: 690 - half, xMax: 690 + half, yMin: top, yMax: bottom + half },
    { xMin: 930 - half, xMax: 930 + half, yMin: top, yMax: bottom + half },
    {
      xMin: 690 - half,
      xMax: 930 + half,
      yMin: bottom - half,
      yMax: bottom + half,
    },
  ];
}

function _getPersonGlyphBoxes(
  recipientCount: number,
  metrics: Readonly<SessionThemeMetrics>,
): StockObstacleBox[] {
  const scale = 30 / 48;
  const padX = (10 + metrics.personStrokeHalf) * scale;
  const padTop = (21 + metrics.personStrokeHalf) * scale;
  const padBottom = (25 + metrics.personStrokeHalf) * scale;
  return Array.from({ length: recipientCount }, (_unused, index) => {
    const gx = 310 + (index % 2) * 185;
    const gy = 200 + Math.floor(index / 2) * 90;
    return {
      xMin: gx - padX,
      xMax: gx + padX,
      yMin: gy - padTop,
      yMax: gy + padBottom,
    };
  });
}

function _getDoseBoxesForPose(
  pose: Readonly<SessionFramePose>,
): StockObstacleBox[] {
  return pose.doses.flatMap((dose) => {
    return dose.visible
      ? [{ xMin: dose.x, xMax: dose.x + 11, yMin: dose.y, yMax: dose.y + 16 }]
      : [];
  });
}

function _getCarrierAndTrayBoxes(
  timeline: readonly SessionFramePose[],
  metrics: Readonly<SessionThemeMetrics>,
): StockObstacleBox[] {
  const carrierBody: StockObstacleBox = {
    xMin: 35 - metrics.emphasisHalf,
    xMax: 245 + metrics.emphasisHalf,
    yMin: 195 - metrics.emphasisHalf,
    yMax: 430 + metrics.emphasisHalf,
  };
  const lidBoxes = timeline.map((pose) => {
    return {
      xMin: Math.min(35, pose.lidX) - metrics.heavyHalf,
      xMax: Math.max(35, pose.lidX) + metrics.heavyHalf,
      yMin: Math.min(195, pose.lidY) - metrics.heavyHalf,
      yMax: Math.max(195, pose.lidY) + metrics.heavyHalf,
    };
  });
  return [
    carrierBody,
    ...lidBoxes,
    ..._getTrayEdges(205, 280),
    ..._getTrayEdges(385, 460),
  ];
}

/**
 * Returns non-text graphic obstacles for headings and totals outside the
 * rounded session container.
 */
export function getSessionOuterObstacles(
  timeline: readonly SessionFramePose[],
  metrics: Readonly<SessionThemeMetrics>,
  totalsOnly: boolean,
): StockObstacleBox[] {
  const activePoses = totalsOnly
    ? timeline.filter((pose) => {
        return pose.totalsVisible;
      })
    : timeline;
  const doseBoxes = activePoses.flatMap(_getDoseBoxesForPose);
  return [
    ..._getCarrierAndTrayBoxes(activePoses, metrics),
    ..._getRectEdges(280, 180, 375, 290, SESSION_UNIT_HALF_STROKE),
    ...doseBoxes,
  ];
}

/**
 * Returns person-glyph and visible-dose obstacles for recipient `index`
 * inside the session container across all frames where it is visible.
 */
export function getSessionRecipientObstacles(
  timeline: readonly SessionFramePose[],
  recipientCount: number,
  recipientIndex: number,
  metrics: Readonly<SessionThemeMetrics>,
): StockObstacleBox[] {
  const personBoxes = _getPersonGlyphBoxes(recipientCount, metrics);
  const doseBoxes = timeline
    .filter((pose) => {
      return pose.recipientVisible[recipientIndex];
    })
    .flatMap(_getDoseBoxesForPose);
  return [...personBoxes, ...doseBoxes];
}
