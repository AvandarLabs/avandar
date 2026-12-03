import {
  WORKSHOP_OBSTACLE_UNIT_HALF,
  getWorkshopRectBorderObstacles,
} from "./getWorkshopObstacleHelpers";
import { getWorkshopPolylinePolygons } from "./getWorkshopPolylinePolygons";
import type { Input } from "../SharedWorkshopBooking.schema";
import type { WorkshopThemeMetrics } from "../SharedWorkshopBookingTextGeometry";
import type { WorkshopObstacle } from "./clearWorkshopObstacleBands";

function _createShapeBox(
  xMin: number,
  xMax: number,
  yMin: number,
  yMax: number,
): WorkshopObstacle {
  return {
    shape: "box",
    box: { xMin, xMax, yMin, yMax },
    kind: "shape",
    motions: [],
  };
}

function _getGuideObstacles(outlineHalf: number): WorkshopObstacle[] {
  return [
    ...getWorkshopPolylinePolygons({
      points: [
        { x: 330, y: 320 },
        { x: 354, y: 320 },
        { x: 354, y: 480 },
        { x: 384, y: 480 },
      ],
      halfStroke: outlineHalf,
      kind: "shape",
      motions: [],
    }),
    ...getWorkshopPolylinePolygons({
      points: [
        { x: 379, y: 476 },
        { x: 384, y: 480 },
        { x: 379, y: 484 },
      ],
      halfStroke: outlineHalf,
      kind: "shape",
      motions: [],
    }),
  ];
}

function _getSewingMachineObstacles(machineHalf: number): WorkshopObstacle[] {
  return [
    ...getWorkshopPolylinePolygons({
      points: [
        { x: 165, y: 410 },
        { x: 165, y: 350 },
        { x: 260, y: 350 },
        { x: 260, y: 375 },
        { x: 240, y: 375 },
        { x: 240, y: 405 },
      ],
      halfStroke: machineHalf,
      kind: "shape",
      motions: [],
    }),
    _createShapeBox(165, 220, 370 - machineHalf, 370 + machineHalf),
    _createShapeBox(240 - machineHalf, 240 + machineHalf, 375, 409),
    _createShapeBox(150, 270, 410 - machineHalf, 410 + machineHalf),
  ];
}

function _getWorkbenchObstacles(machineHalf: number): WorkshopObstacle[] {
  return [
    _createShapeBox(150, 270, 410 - machineHalf, 410 + machineHalf),
    ...getWorkshopPolylinePolygons({
      points: [
        { x: 180, y: 400 },
        { x: 220, y: 365 },
      ],
      halfStroke: machineHalf,
      kind: "shape",
      motions: [],
    }),
    ...getWorkshopPolylinePolygons({
      points: [
        { x: 215, y: 360 },
        { x: 237, y: 382 },
      ],
      halfStroke: machineHalf,
      kind: "shape",
      motions: [],
    }),
    _createShapeBox(170, 260, 394 - machineHalf, 394 + machineHalf),
  ];
}

function _getMachineObstacles(
  kind: Input["machine"]["kind"],
  machineHalf: number,
): WorkshopObstacle[] {
  const table: WorkshopObstacle[] = [
    _createShapeBox(100, 310, 418 - machineHalf, 418 + machineHalf),
    _createShapeBox(120 - machineHalf, 120 + machineHalf, 418, 490),
    _createShapeBox(290 - machineHalf, 290 + machineHalf, 418, 490),
  ];
  return [
    ...table,
    ...(kind === "sewing-machine"
      ? _getSewingMachineObstacles(machineHalf)
      : _getWorkbenchObstacles(machineHalf)),
  ];
}

function _getGhostObstacles(
  input: Readonly<Input>,
  slotWidth: number,
): WorkshopObstacle[] {
  if (!input.showOriginalRequests) {
    return [];
  }
  const stripWidth = slotWidth - 12;
  return input.requests.flatMap((request, index) => {
    if (request.agreedSlotId === null) {
      return [];
    }
    const slotIndex = input.timeSlots.findIndex((slot) => {
      return slot.id === request.requestedSlotId;
    });
    return getWorkshopRectBorderObstacles(
      390 + slotIndex * slotWidth,
      170 + index * 66,
      stripWidth,
      40,
      WORKSHOP_OBSTACLE_UNIT_HALF,
      "box",
      [],
    );
  });
}

/**
 * Returns static guide, time-ruler, machine, and original-request ghost border
 * obstacles for `shared-workshop-booking`.
 */
export function getWorkshopStaticObstacles(
  input: Readonly<Input>,
  metrics: Readonly<WorkshopThemeMetrics>,
): WorkshopObstacle[] {
  const slotWidth = 540 / input.timeSlots.length;
  const rulerObstacles = input.timeSlots.map((_slot, index) => {
    return _createShapeBox(
      390 + index * slotWidth - WORKSHOP_OBSTACLE_UNIT_HALF,
      390 + (index + 1) * slotWidth + WORKSHOP_OBSTACLE_UNIT_HALF,
      490,
      500 + WORKSHOP_OBSTACLE_UNIT_HALF,
    );
  });
  return [
    ..._getGuideObstacles(metrics.outlineHalf),
    ...rulerObstacles,
    ..._getMachineObstacles(input.machine.kind, metrics.machineHalf),
    ..._getGhostObstacles(input, slotWidth),
  ];
}
