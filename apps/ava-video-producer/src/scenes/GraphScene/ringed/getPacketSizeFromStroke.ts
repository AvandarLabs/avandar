/** The smallest radius at which a packet is easy to follow in a film. */
const LEAST_RADIUS = 9;
/** The largest radius that leaves cards and parallel lines their room. */
const MOST_RADIUS = 24;

/**
 * The heaviest line a graph with ringed packets draws. A heavier one leaves a
 * packet no room beside its arrowhead, and its tip runs into a card's words.
 */
export const MOST_EDGE_WIDTH = MOST_RADIUS / 3;

/** The parts of a ringed packet, in canvas pixels. */
export type PacketSize = Readonly<{
  /** The whole round part, its rim included. */
  radius: number;
  rimWidth: number;
  /** How far the tail reaches back from the middle of the packet. */
  tailLength: number;
}>;

/**
 * The size of a ringed packet that suits the weight of the lines it rides.
 * Heavier lines get larger packets, within what a graph has room for. Pass
 * `most` to shrink a packet to a short line.
 */
export function getPacketSizeFromStroke({
  strokeWidth,
  most = MOST_RADIUS,
}: Readonly<{ strokeWidth: number; most?: number }>): PacketSize {
  const radius = Math.min(
    Math.max(LEAST_RADIUS, 3 * strokeWidth),
    MOST_RADIUS,
    most,
  );
  return {
    radius,
    rimWidth: Math.min(strokeWidth, radius / 3),
    tailLength: radius * 2.75,
  };
}
