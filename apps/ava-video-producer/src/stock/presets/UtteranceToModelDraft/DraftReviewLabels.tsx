import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import type { Input } from "./UtteranceToModelDraft.schema";
import type { ReactNode } from "react";

type Props = { input: Input };

/** Paints the supplied review copy and status for DraftReview. */
export function DraftReviewLabels({ input }: Readonly<Props>): ReactNode {
  return (
    <LabelSlots
      labels={[
        [input.review.reviewerLabel, 60, 515, 400, 12, 3],
        [input.review.note, 480, 515, 420, 12, 3],
        [
          input.review.outcome === "accept"
            ? input.copy.accepted
            : input.copy.pending,
          60,
          565,
          810,
          12,
          2,
        ],
      ]}
      fits={[
        {
          slotId: "review.reviewerLabel",
          fieldPath: ["review", "reviewerLabel"],
        },
        { slotId: "review.note", fieldPath: ["review", "note"] },
        {
          slotId: "review.status",
          fieldPath: [
            "copy",
            input.review.outcome === "accept" ? "accepted" : "pending",
          ],
        },
      ]}
    />
  );
}
