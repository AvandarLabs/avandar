import { Motion } from "../../../motion";
import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { AssociationRatio } from "./AssociationRatio";
import { getAssociationFromInput } from "./getAssociationFromInput";
import {
  ambiguityMessage,
  unresolvedMessage,
} from "./PdfNearestLabelReview.controls";
import { ReviewTiming } from "./ReviewTiming";
import type { Input } from "./PdfNearestLabelReview.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
};
/**
 * Uncertainty remains explicit independently of optional numeric annotations.
 */
export function AssociationStatus({
  input,
  frame,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const association = getAssociationFromInput(input);
  return (
    <g
      opacity={Motion.ramp({
        frame,
        at: ReviewTiming.STATUS_CUE,
        dur: motion.whip,
        easing: motion.reveal.easing,
      })}
    >
      {" "}
      {input.showDistanceValues ? (
        <AssociationRatio ratio={association.ratio} />
      ) : undefined}
      {association.isAmbiguous ? (
        <LabelSlots
          fits={[{ slotId: "status.ambiguity", fieldPath: ["labels"] }]}
          labels={[[ambiguityMessage.message, 60, 585, 420, 14, 1]]}
        />
      ) : undefined}
      {input.reviewedLabelId === null ? (
        <LabelSlots
          fits={[
            { slotId: "status.unresolved", fieldPath: ["reviewedLabelId"] },
          ]}
          labels={[[unresolvedMessage.message, 540, 580, 360, 14, 1]]}
        />
      ) : undefined}
    </g>
  );
}
