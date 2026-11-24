import { FitText } from "../../../primitives/FitText/FitText";
import { useFeedbackTextSlot } from "../useFeedbackTextSlot";
import type { getFeedbackStateFromInputAndFrame } from "../getFeedbackStateFromInputAndFrame";
import type { ReactNode } from "react";

type Props = {
  clipId: string;
  round: ReturnType<typeof getFeedbackStateFromInputAndFrame>["round"];
  roundIndex: ReturnType<
    typeof getFeedbackStateFromInputAndFrame
  >["roundIndex"];
  x: ReturnType<typeof getFeedbackStateFromInputAndFrame>["x"];
};

/** Renders the draft label with authored geometry. */
export function FeedbackDraftDraftLabel({
  clipId,
  round,
  roundIndex,
  x,
}: Readonly<Props>): ReactNode {
  const slotContext = useFeedbackTextSlot(`rounds.${roundIndex}.draft`, x);
  return (
    <g clipPath={`url(#${clipId}-draft)`}>
      <FitText
        slotContext={slotContext}
        text={round.draft}
        x={x + 16}
        y={247}
        width={268}
        fontSize={18}
        maxLines={3}
        breakLongWords
        normalizeWhitespace
      />
    </g>
  );
}
