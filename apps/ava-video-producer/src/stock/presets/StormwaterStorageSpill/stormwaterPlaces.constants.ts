/** Which side of the basin the water spills over. */
export type OverflowSide = "left" | "right";

/** How wide the stage is. A spill on the left mirrors the scene in it. */
const STAGE_WIDTH = 960;

/**
 * Where everything stands on the 960 by 600 stage when the water spills to
 * the right. Read an `x` of the terrain, the operator or the labels through
 * `getSidedX`, so that the operator is always on the bank without the spill.
 */
export const STORMWATER_PLACES = {
  /** The surface of both banks, and their outer ends. */
  bank: { y: 230, left: 16, right: 944 },
  /** The basin. Its full height stands for the larger of storm and capacity. */
  basin: { left: 340, right: 620, floor: 380, height: 140 },
  /** The openings in the floor. */
  mouths: { infiltration: 390, discharge: 570, width: 12 },
  /** The cut at the end of the spillway that the excess falls into. */
  trench: { left: 812, right: 932, floor: 418, fallX: 821 },
  /** The lower end of the ground. */
  groundBottom: 424,
  /** Where water gathers. The full width stands for the whole storm. */
  slot: { y: 405, width: 100, height: 12 },
  /** The inflow falls here, right beside its label. */
  inflow: { x: 480, top: 106 },
  /** Beside the inflow, on the side without the operator. */
  inflowLabel: { x: 494, y: 118, width: 215, bottom: 170 },
  /** The operator's shoulder. */
  operator: { x: 276, y: 194, size: 64 },
  /** The hub of the wheel that sets the outlets. */
  wheel: { x: 312, y: 196, radius: 12 },
  /** Behind the operator, away from the wheel. */
  operatorLabel: { x: 236, width: 200, top: 94, bottom: 222, middle: 192 },
  /** The capacity rule starts at the bank and ends at the crest. */
  ruleStart: 326,
  /** At the end of the rule that points into the bank. */
  capacityLabel: { x: 318, width: 200, top: 237, bottom: 375 },
  /** The names and amounts of the four destinations, in columns. */
  rail: { x: 54, pitch: 222, width: 196, nameY: 440, bottom: 534 },
  /** The sum of all amounts, on as many lines as it takes. */
  equation: { x: 40, width: 880, top: 536, bottom: 581 },
} as const;

/** The place of an `x` in the scene, mirrored for a spill on the left. */
export function getSidedX({
  x,
  side,
}: Readonly<{ x: number; side: OverflowSide }>): number {
  return side === "left" ? STAGE_WIDTH - x : x;
}
