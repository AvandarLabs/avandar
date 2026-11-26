import {
  WORKSHOP_OBSTACLE_UNIT_HALF,
  getWorkshopMiterCornerBox,
  getWorkshopRectBorderBoxes,
  getWorkshopSegmentBox,
} from "./getWorkshopObstacleHelpers";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../SharedWorkshopBooking.schema";
import type { WorkshopThemeMetrics } from "../SharedWorkshopBookingTextGeometry";

function _getGuideBoxes(outlineHalf: number): StockObstacleBox[] {
  return [
    {
      xMin: 330,
      xMax: 354 + outlineHalf,
      yMin: 320 - outlineHalf,
      yMax: 320 + outlineHalf,
    },
    {
      xMin: 354 - outlineHalf,
      xMax: 354 + outlineHalf,
      yMin: 320 - outlineHalf,
      yMax: 480 + outlineHalf,
    },
    {
      xMin: 354 - outlineHalf,
      xMax: 384,
      yMin: 480 - outlineHalf,
      yMax: 480 + outlineHalf,
    },
    getWorkshopSegmentBox({ x: 379, y: 476 }, { x: 384, y: 480 }, outlineHalf),
    getWorkshopSegmentBox({ x: 384, y: 480 }, { x: 379, y: 484 }, outlineHalf),
    getWorkshopMiterCornerBox(
      { x: 384, y: 480 },
      { x: 5, y: 4 },
      { x: -5, y: 4 },
      outlineHalf,
    ),
  ];
}

function _getSewingMachineBoxes(h: number): StockObstacleBox[] {
  return [
    { xMin: 165 - h, xMax: 165 + h, yMin: 350 - h, yMax: 410 },
    { xMin: 165 - h, xMax: 260 + h, yMin: 350 - h, yMax: 350 + h },
    { xMin: 260 - h, xMax: 260 + h, yMin: 350 - h, yMax: 375 + h },
    { xMin: 240 - h, xMax: 260 + h, yMin: 375 - h, yMax: 375 + h },
    { xMin: 240 - h, xMax: 240 + h, yMin: 375 - h, yMax: 409 },
    { xMin: 165, xMax: 220, yMin: 370 - h, yMax: 370 + h },
    { xMin: 150, xMax: 270, yMin: 410 - h, yMax: 410 + h },
  ];
}

function _getMachineBoxes(
  kind: Input["machine"]["kind"],
  machineHalf: number,
): StockObstacleBox[] {
  const table: StockObstacleBox[] = [
    { xMin: 100, xMax: 310, yMin: 418 - machineHalf, yMax: 418 + machineHalf },
    { xMin: 120 - machineHalf, xMax: 120 + machineHalf, yMin: 418, yMax: 490 },
    { xMin: 290 - machineHalf, xMax: 290 + machineHalf, yMin: 418, yMax: 490 },
  ];
  if (kind === "sewing-machine") {
    return [...table, ..._getSewingMachineBoxes(machineHalf)];
  }
  return [
    ...table,
    { xMin: 150, xMax: 270, yMin: 410 - machineHalf, yMax: 410 + machineHalf },
    getWorkshopSegmentBox({ x: 180, y: 400 }, { x: 220, y: 365 }, machineHalf),
    getWorkshopSegmentBox({ x: 215, y: 360 }, { x: 237, y: 382 }, machineHalf),
    { xMin: 170, xMax: 260, yMin: 394 - machineHalf, yMax: 394 + machineHalf },
  ];
}

/**
 * Returns static guide, time-ruler, machine, and original-request ghost border
 * obstacle boxes for `shared-workshop-booking`.
 */
export function getWorkshopStaticObstacles(
  input: Readonly<Input>,
  metrics: Readonly<WorkshopThemeMetrics>,
): StockObstacleBox[] {
  const slotWidth = 540 / input.timeSlots.length;
  const stripWidth = slotWidth - 12;
  const rulerBoxes = input.timeSlots.map((_slot, index): StockObstacleBox => {
    return {
      xMin: 390 + index * slotWidth - WORKSHOP_OBSTACLE_UNIT_HALF,
      xMax: 390 + (index + 1) * slotWidth + WORKSHOP_OBSTACLE_UNIT_HALF,
      yMin: 490,
      yMax: 500 + WORKSHOP_OBSTACLE_UNIT_HALF,
    };
  });
  const ghostBoxes = input.showOriginalRequests
    ? input.requests.flatMap((request, index) => {
        if (request.agreedSlotId === null) {
          return [];
        }
        const slotIndex = input.timeSlots.findIndex((slot) => {
          return slot.id === request.requestedSlotId;
        });
        return getWorkshopRectBorderBoxes(
          390 + slotIndex * slotWidth,
          170 + index * 66,
          stripWidth,
          40,
          WORKSHOP_OBSTACLE_UNIT_HALF,
        );
      })
    : [];
  return [
    ..._getGuideBoxes(metrics.outlineHalf),
    ...rulerBoxes,
    ..._getMachineBoxes(input.machine.kind, metrics.machineHalf),
    ...ghostBoxes,
  ];
}
