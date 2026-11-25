import { Motion } from "../../../motion";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { AssociationMessageSlot } from "./AssociationMessageSlot";
import { AssociationRatioStatus } from "./AssociationRatioStatus";
import { getAssociationFromInput } from "./getAssociationFromInput";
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
      {input.showDistanceValues ? <AssociationRatioStatus /> : undefined}
      {association.isAmbiguous ? (
        <AssociationMessageSlot slotId="status.ambiguity" />
      ) : undefined}
      {input.reviewedLabelId === null ? (
        <AssociationMessageSlot slotId="status.unresolved" />
      ) : undefined}
    </g>
  );
}
