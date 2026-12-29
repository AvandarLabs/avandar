import { DISPLACEMENT_CUES, LINE_SHARE } from "./displacementCues.constants";

/** The frames on which one location is moved and given out. */
export type DisplacementCues = {
  /** Its line sets out. */
  line: number;
  /** Its line has settled, and its new place appears. */
  settled: number;
  /** Its new place stands on the local map. */
  settledWhole: number;
  /** Its new place appears on display. */
  given: number;
  givenWhole: number;
};

/**
 * When a location is moved and when it is given out. All of them are moved
 * first, each in an equal part of the time, so that nothing appears on display
 * while a line is still drawn.
 */
export function getDisplacementCues({
  index,
  numLocations,
}: Readonly<{ index: number; numLocations: number }>): DisplacementCues {
  const { moves, movesWhole, given, givenStep } = DISPLACEMENT_CUES;
  const frames = (movesWhole - moves) / numLocations;
  const line = moves + index * frames;
  const givenAt = given + index * givenStep;
  return {
    line,
    settled: line + frames * LINE_SHARE,
    settledWhole: line + frames,
    given: givenAt,
    givenWhole: givenAt + givenStep,
  };
}
