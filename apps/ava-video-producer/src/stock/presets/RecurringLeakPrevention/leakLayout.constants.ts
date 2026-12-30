/** A place on the stage. */
export type Point = { x: number; y: number };

function _getPlace([x, y]: readonly [number, number]): Point {
  return { x, y };
}

/** The middle of the leaking joint, where every repair is made. */
export const JOINT: Point = _getPlace([480, 260]);

/** How large the worker is, and what that makes of the glyph's own units. */
export const PERSON_SIZE = 80;
/** The scale of a person of that size. */
export const PERSON_SCALE = PERSON_SIZE / 48;
/** The shoulders of the worker, who stands on the floor of the tray. */
export const SHOULDER: Point = _getPlace([320, 412]);
/** The near hand as it hangs before there is anything to do. */
export const HANGING_HAND: Point = _getPlace([
  SHOULDER.x + 10 * PERSON_SCALE,
  SHOULDER.y + 5 * PERSON_SCALE,
]);
/** The near hand in front of the worker, with room for what it holds. */
export const READY_HAND: Point = _getPlace([376, 392]);

/** The tray that catches the drops. */
export const TRAY: {
  /** The edge that the drops end at. */
  top: number;
  /** From one side to the other. */
  width: number;
  /** From the edge to the floor. */
  height: number;
  /** From its left side to where a hand holds it. */
  grip: number;
} = { top: 430, width: 130, height: 24, grip: 10 };

/** The left side of the tray when it stands under the joint. */
export const TRAY_SEAT = JOINT.x - TRAY.width / 2;
/** The left side of the tray where the worker sets it down first. */
export const TRAY_START = 362;

/** The seal that goes around the joint. */
export const SEAL: {
  /** Along the pipe. */
  width: number;
  /** Across the pipe, and past it on both sides. */
  height: number;
} = { width: 18, height: 44 };

/** How far to the left of the joint a new seal is put on the pipe. */
export const SEAL_APPROACH = 28;
