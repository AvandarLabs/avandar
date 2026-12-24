import { HEADLINE_BOX, WINDOW_BOXES } from "./windowTilt";
import type { TiltedWindowSceneProps } from "../scenes.types";
import type { WindowStage } from "./WindowMotion/WindowMotion.types";

/** Clear space kept beside a pushed-in window, as a share of the width. */
const ROOM_GAP = 0.0125;

type ColumnRoomOptions = Readonly<
  Pick<TiltedWindowSceneProps, "camera" | "windowBox"> & {
    width: number;
    height: number;
    tilt: WindowStage["tilt"];
  }
>;

function _toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/** How far left of its middle the resting window's left edge is painted. */
function _getLeftReach({
  boxWidth,
  boxHeight,
  tilt,
}: Readonly<{
  boxWidth: number;
  boxHeight: number;
  tilt: WindowStage["tilt"];
}>): number {
  const [aroundX, aroundY, aroundZ] = [
    tilt.rotateX,
    tilt.rotateY,
    tilt.rotateZ,
  ].map(_toRadians);
  const corners = [-boxHeight / 2, boxHeight / 2].map((y) => {
    const x = -boxWidth / 2;
    const spunX = x * Math.cos(aroundZ) - y * Math.sin(aroundZ);
    const spunY = x * Math.sin(aroundZ) + y * Math.cos(aroundZ);
    const depth = spunY * Math.sin(aroundX);
    const turnedX = spunX * Math.cos(aroundY) + depth * Math.sin(aroundY);
    const turnedZ = depth * Math.cos(aroundY) - spunX * Math.sin(aroundY);
    return (turnedX * tilt.perspective) / (tilt.perspective - turnedZ);
  });
  return -Math.min(...corners);
}

/**
 * How wide text may be in the column beside the window: the whole column, or
 * what the window leaves of it when its camera is pushed in the farthest.
 */
export function getColumnRoomFromCamera({
  camera = [],
  windowBox = "default",
  width,
  height,
  tilt,
}: ColumnRoomOptions): number {
  const box = WINDOW_BOXES[windowBox];
  const boxWidth = box.width * width;
  const left =
    (box.x + box.width / 2) * width -
    _getLeftReach({ boxWidth, boxHeight: box.height * height, tilt });
  const farthest = camera.map(({ x, zoom }) => {
    const anchor = box.x * width + x * boxWidth;
    return anchor + (left - anchor) * zoom;
  });
  return Math.min(
    HEADLINE_BOX.width * width,
    Math.min(left, ...farthest) - (HEADLINE_BOX.x + ROOM_GAP) * width,
  );
}
