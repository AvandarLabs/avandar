import { FEET } from "./shopLayout.constants";
import type { Point } from "../shopMotion/getPointOnPath";

/** The size both people are drawn at, in `PersonGlyph` units. */
export const PERSON_SIZE = 112;

/** Where the glyph has its feet and its hands, seen from its shoulder. */
const GLYPH = { feetY: 25 / 48, handX: 10 / 48, handY: 5 / 48 } as const;

/**
 * A person's shoulder and the resting places of their two hands, for somebody
 * who stands on the floor at an x.
 */
export function getPersonAnchors(x: number): {
  shoulder: Point;
  leftHand: Point;
  rightHand: Point;
} {
  const shoulder = { x, y: FEET - GLYPH.feetY * PERSON_SIZE };
  const y = shoulder.y + GLYPH.handY * PERSON_SIZE;
  const reach = GLYPH.handX * PERSON_SIZE;
  return {
    shoulder,
    leftHand: { x: x - reach, y },
    rightHand: { x: x + reach, y },
  };
}
