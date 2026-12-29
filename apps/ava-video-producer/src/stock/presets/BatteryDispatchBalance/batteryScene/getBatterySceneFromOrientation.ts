import { match } from "ts-pattern";
import { TERMINAL, VESSEL } from "./batteryScene.constants";
import type { BatteryTextPlace } from "../batteryCopy/getBatteryTextLayout";
import type { Input } from "../BatteryDispatchBalance.schema";
import type { BatteryLegKey } from "../batteryLedger/getBatteryLedgerFromFrame";
import type { RoutePoint } from "../batteryRoute/getRouteShapeFromPoints/getRouteShapeFromPoints";
import type { SceneWidths } from "./useSceneWidths";

/** Where a label stands, without the text in it. */
export type BatteryLabelPlace = Omit<BatteryTextPlace, "text">;

/** Where one layout puts the battery, its routes and their labels. */
export type BatteryScene = {
  /** The top left corner of the casing. */
  vessel: RoutePoint;
  /** Corners of every route, from where energy leaves to where it arrives. */
  routes: Record<BatteryLegKey, RoutePoint[]>;
  source: BatteryLabelPlace;
  load: BatteryLabelPlace;
  /** Holds the caption and the amount under it. */
  capacity: BatteryLabelPlace;
};

const LABEL = { maxLines: 3 } as const;

/** Labels under both ends of the pipe and over the battery. */
const HORIZONTAL_LABELS = {
  source: { ...LABEL, x: 32, y: 322, width: 250, top: 308, bottom: 394 },
  load: {
    ...LABEL,
    x: 928,
    y: 322,
    width: 250,
    top: 308,
    bottom: 420,
    anchor: "end",
  },
  capacity: {
    ...LABEL,
    x: 480,
    y: 160,
    width: 340,
    top: 147,
    bottom: 210,
    anchor: "middle",
  },
} satisfies Pick<BatteryScene, "source" | "load" | "capacity">;

/** Labels before the pipe, behind it and beside the battery. */
const VERTICAL_LABELS = {
  source: {
    ...LABEL,
    x: 286,
    y: 154,
    width: 254,
    top: 140,
    bottom: 230,
    anchor: "end",
  },
  load: { ...LABEL, x: 500, y: 396, width: 420, top: 380, bottom: 425 },
  capacity: { ...LABEL, x: 500, y: 185, width: 420, top: 150, bottom: 376 },
} satisfies Pick<BatteryScene, "source" | "load" | "capacity">;

/** Energy crosses the canvas from left to right, through the battery. */
function _getHorizontalScene({
  pipe,
  wall,
  widestWall,
}: Readonly<SceneWidths>): BatteryScene {
  const pipeY = 290;
  const vessel = { x: 398, y: 220 };
  // The casing is painted over the routes, so they keep off its outline.
  const outlet = vessel.x + VESSEL.width + wall;
  return {
    vessel,
    routes: {
      charge: [
        { x: 32, y: pipeY },
        { x: vessel.x - widestWall, y: pipeY },
      ],
      // Lost on the way in, so it leaves from the pipe.
      chargeLoss: [
        { x: 318, y: pipeY + pipe / 2 },
        { x: 318, y: 380 },
      ],
      delivery: [
        { x: outlet, y: pipeY },
        { x: 928, y: pipeY },
      ],
      // Lost from what is stored, so it leaves from the battery.
      dischargeLoss: [
        { x: outlet, y: 345 },
        { x: 630, y: 345 },
        { x: 630, y: 380 },
      ],
    },
    ...HORIZONTAL_LABELS,
  };
}

/** Energy enters at the top of the battery and leaves at the bottom. */
function _getVerticalScene({
  pipe,
  wall,
}: Readonly<SceneWidths>): BatteryScene {
  const vessel = { x: 320, y: 195 };
  const pipeX = vessel.x + VESSEL.width / 2;
  const outlet = vessel.y + VESSEL.height + wall;
  return {
    vessel,
    routes: {
      charge: [
        { x: 300, y: 150 },
        { x: pipeX, y: 150 },
        { x: pipeX, y: vessel.y - TERMINAL.height },
      ],
      chargeLoss: [
        { x: pipeX + pipe / 2, y: 150 },
        { x: 474, y: 150 },
      ],
      delivery: [
        { x: pipeX, y: outlet },
        { x: pipeX, y: 392 },
        { x: 484, y: 392 },
      ],
      dischargeLoss: [
        { x: 350, y: outlet },
        { x: 350, y: 408 },
      ],
    },
    ...VERTICAL_LABELS,
  };
}

/**
 * The geometry of one layout. Both tell the same story with the same parts,
 * so everything that is drawn reads its place from here.
 */
export function getBatterySceneFromOrientation({
  orientation,
  widths,
}: Readonly<{
  orientation: Input["orientation"];
  widths: SceneWidths;
}>): BatteryScene {
  return match(orientation)
    .with("horizontal", () => {
      return _getHorizontalScene(widths);
    })
    .with("vertical", () => {
      return _getVerticalScene(widths);
    })
    .exhaustive();
}
