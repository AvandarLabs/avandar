import { CATCHMENT_CUES } from "./catchmentCues.constants";

/**
 * When an area answers on the home in more than one of them, by its place
 * among the areas around that home. Two answer one after the other, three or
 * four in two pairs.
 */
export function getAnswerCueFromIndex({
  index,
  numAnswers,
}: Readonly<{ index: number; numAnswers: number }>): number {
  const isFirst = numAnswers > 2 ? index < 2 : index === 0;
  return isFirst ? CATCHMENT_CUES.answers : CATCHMENT_CUES.otherAnswers;
}
