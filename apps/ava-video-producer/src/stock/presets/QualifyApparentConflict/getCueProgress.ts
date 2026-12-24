import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";

/**
 * Eased progress of a move that answers a cue: 0 up to the cue, also between
 * two frames, under way on its very frame, and 1 on its last one.
 */
export function getCueProgress({
  cue,
  ...move
}: Readonly<{
  frame: number;
  cue: number;
  /** The last frame of the move. */
  to: number;
  easing: (progress: number) => number;
}>): number {
  return move.frame < cue ? 0 : getSteadyProgress({ ...move, from: cue - 1 });
}
