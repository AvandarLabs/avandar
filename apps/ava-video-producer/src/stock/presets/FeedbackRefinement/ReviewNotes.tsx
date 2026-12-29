import { FeedbackNote } from "./FeedbackNote";
import { getFeedbackNoteFromSchedule } from "./getFeedbackNoteFromSchedule";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { Input } from "./FeedbackRefinement.schema";
import type { FeedbackSchedule } from "./getFeedbackSchedule";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  input: Input;
  cardX: number;
  schedule: FeedbackSchedule;
  motion: VideoMotion;
};

/** Every note that is on the card or in the trail, in round order. */
export function ReviewNotes({
  frame,
  input,
  cardX,
  schedule,
  motion,
}: Readonly<Props>): ReactNode {
  return input.rounds.map(({ draft, feedback }, round) => {
    const note = getFeedbackNoteFromSchedule({
      frame,
      round,
      cardX,
      hasTrail: input.showReviewTrail,
      schedule,
      motion,
    });
    return note ? (
      <FeedbackNote key={draft} index={round} text={feedback} note={note} />
    ) : undefined;
  });
}
