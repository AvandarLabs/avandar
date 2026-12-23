import { match } from "ts-pattern";
import { LABEL_SIZE } from "./batteryScene.constants";
import type { BatteryTextBox } from "../batteryCopy/getBatteryTextLayout";
import type { Input } from "../BatteryDispatchBalance.schema";
import type { BatteryLegKey } from "../batteryLedger/getBatteryLedgerFromFrame";
import type { RoutePoint } from "../batteryRoute/getRouteShapeFromPoints";

/** Where a label stands, without the text in it. */
export type BatteryLabelBox = Omit<BatteryTextBox, "text">;

/** Where one layout puts the battery, its routes and their labels. */
export type BatteryScene = {
  /** The top left corner of the casing. */
  vessel: RoutePoint;
  /** Corners of every route, from where energy leaves to where it arrives. */
  routes: Record<BatteryLegKey, RoutePoint[]>;
  source: BatteryLabelBox;
  load: BatteryLabelBox;
  capacity: BatteryLabelBox;
};

const LABEL = { fontSize: LABEL_SIZE, maxLines: 3 } as const;

/** Energy crosses the canvas from left to right, through the battery. */
function _getHorizontalScene(pipeWidth: number): BatteryScene {
  const pipeY = 290;
  return {
    vessel: { x: 398, y: 220 },
    routes: {
      charge: [
        { x: 32, y: pipeY },
        { x: 398, y: pipeY },
      ],
      // Lost on the way in, so it leaves from the pipe.
      chargeLoss: [
        { x: 318, y: pipeY + pipeWidth / 2 },
        { x: 318, y: 380 },
      ],
      delivery: [
        { x: 562, y: pipeY },
        { x: 928, y: pipeY },
      ],
      // Lost from what is stored, so it leaves from the battery.
      dischargeLoss: [
        { x: 562, y: 345 },
        { x: 630, y: 345 },
        { x: 630, y: 380 },
      ],
    },
    source: { ...LABEL, x: 32, y: 322, width: 250, bottom: 398 },
    load: { ...LABEL, x: 928, y: 322, width: 250, bottom: 420, anchor: "end" },
    capacity: {
      ...LABEL,
      x: 480,
      y: 160,
      width: 340,
      bottom: 195,
      anchor: "middle",
    },
  };
}

/** Energy enters at the top of the battery and leaves at the bottom. */
function _getVerticalScene(pipeWidth: number): BatteryScene {
  const pipeX = 402;
  return {
    vessel: { x: 320, y: 195 },
    routes: {
      charge: [
        { x: 300, y: 150 },
        { x: pipeX, y: 150 },
        { x: pipeX, y: 187 },
      ],
      chargeLoss: [
        { x: pipeX + pipeWidth / 2, y: 150 },
        { x: 474, y: 150 },
      ],
      delivery: [
        { x: pipeX, y: 365 },
        { x: pipeX, y: 392 },
        { x: 484, y: 392 },
      ],
      dischargeLoss: [
        { x: 350, y: 365 },
        { x: 350, y: 408 },
      ],
    },
    source: {
      ...LABEL,
      x: 286,
      y: 154,
      width: 254,
      bottom: 230,
      anchor: "end",
    },
    load: { ...LABEL, x: 500, y: 396, width: 420, bottom: 425 },
    capacity: { ...LABEL, x: 500, y: 185, width: 420, bottom: 260 },
  };
}

/**
 * The geometry of one layout. Both tell the same story with the same parts,
 * so everything that is drawn reads its place from here.
 */
export function getBatterySceneFromOrientation({
  orientation,
  pipeWidth,
}: Readonly<{
  orientation: Input["orientation"];
  /** Painted width of the two main routes, whose edges losses leave from. */
  pipeWidth: number;
}>): BatteryScene {
  return match(orientation)
    .with("horizontal", () => {
      return _getHorizontalScene(pipeWidth);
    })
    .with("vertical", () => {
      return _getVerticalScene(pipeWidth);
    })
    .exhaustive();
}
