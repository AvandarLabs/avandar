/** A place on the stage. */
export type Point = {
  /** From the left edge of the stage. */
  x: number;
  /** From the top edge of the stage. */
  y: number;
};

/** The size both people are drawn at. */
export const PERSON_SIZE = 120;
/** The height of their shoulders. Their feet stand in front of the wall. */
export const SHOULDER_Y = 366;
/** Stage units for each unit of a `PersonGlyph`. */
export const PERSON_SCALE = PERSON_SIZE / 48;
/** Where the floor meets the wall that the locker and the doorway are in. */
export const FLOOR_Y = 410;

/** Where the learner stands on the way. */
export const LEARNER_X = {
  /** Before anybody moves. */
  start: 200,
  /** In front of the locker, with the whole door in reach. */
  locker: 390,
  /** In the doorway of the classroom. */
  room: 730,
};

/** Where the companion stands on the way. */
export const COMPANION_X = {
  /** Before anybody moves. */
  start: 115,
  /** Beside the locker, clear of its door. */
  locker: 262,
  /** Where a companion stops who stands back. */
  "stands-back": 510,
  /** Where a companion stops who comes along. */
  alongside: 625,
};

/** The locker. Its door is as wide as the locker and hinged on the left. */
export const LOCKER = {
  /** The left edge, which the door hangs on. */
  x: 335,
  /** The upper edge. */
  top: 215,
  /** The width of the locker and of its shut door. */
  width: 110,
};

/** The frame of the classroom's doorway. */
export const DOORWAY = {
  /** The outer left edge. */
  left: 670,
  /** The outer right edge. */
  right: 790,
  /** The outer upper edge. */
  top: 215,
};

/** The middles of the locker and the doorway, and of all that names them. */
export const PLACE_MIDDLES = [390, 730] as const;

/** How far the door is open in the end, in degrees. */
export const OPEN_ANGLE = 83;
/**
 * The handle, near the free edge of the shut door. It is far enough under the
 * shoulder that a hand which passes the body stays off both hanging arms.
 */
const HANDLE = { fromHinge: 100, y: 381 };

/** How wide the door looks from the front at an angle. */
export function getDoorWidth(angle: number): number {
  return LOCKER.width * Math.cos((angle * Math.PI) / 180);
}

/** Where the handle is at an angle of the door it turns with. */
export function getHandle(angle: number): Point {
  const share = getDoorWidth(angle) / LOCKER.width;
  return { x: LOCKER.x + HANDLE.fromHinge * share, y: HANDLE.y };
}

/** The right hand of somebody at a place whose arms hang down. */
export function getRestingHand(x: number): Point {
  return { x: x + 10 * PERSON_SCALE, y: SHOULDER_Y + 5 * PERSON_SCALE };
}
