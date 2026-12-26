type Point = { x: number; y: number };

/** The `PersonGlyph` size at which its own units are stage units. */
const GLYPH_SIZE = 48;
/** How far an arm goes sideways for each unit down, to show by the body. */
const LEAST_SLOPE = 0.65;
/** Where the elbow is on the way down to the hand. */
const ELBOW_SHARE = 0.75;
/** The lowest an elbow goes, just over the feet, in glyph units. */
const LOWEST_ELBOW = 24;

/**
 * The path of a painted arm on a `PersonGlyph`, from the shoulder to the hand.
 * It is straight while that takes it clear of the body. A low hand near the
 * body would leave the arm on the torso, where it does not read as an arm, so
 * its elbow goes out to its own side.
 */
export function getArmPathFromShoulder({
  shoulder,
  hand,
  size,
  side,
}: Readonly<{
  shoulder: Point;
  hand: Point;
  /** The size the person is drawn at. */
  size: number;
  side: "left" | "right";
}>): string {
  const outward = side === "left" ? -1 : 1;
  const depth = hand.y - shoulder.y;
  const start = `M${shoulder.x} ${shoulder.y}`;
  const end = `L${hand.x} ${hand.y}`;
  if (depth <= 0 || outward * (hand.x - shoulder.x) >= LEAST_SLOPE * depth) {
    return `${start} ${end}`;
  }
  const elbowDepth = Math.min(
    ELBOW_SHARE * depth,
    (LOWEST_ELBOW * size) / GLYPH_SIZE,
  );
  const elbowX = shoulder.x + outward * LEAST_SLOPE * elbowDepth;
  return `${start} L${elbowX} ${shoulder.y + elbowDepth} ${end}`;
}
