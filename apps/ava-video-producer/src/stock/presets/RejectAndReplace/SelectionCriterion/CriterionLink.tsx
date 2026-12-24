import { getSteadyProgress } from "../../../primitives/getSteadyProgress/getSteadyProgress";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SELECTION_SLOT, SLOT_CENTER } from "../selectionLayout";
import { CONTACT_CUE, LINK_COMPLETE_BY, LINK_CUE } from "../selectionSchedule";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  accent: string;
  /** Where the criterion's painted letters end. */
  criterionBottom: number;
};

/** The room between the letters and the line. */
const TEXT_GAP = 1;
/** The upper edge of the slot's own line, which the link ends on. */
const SLOT_EDGE = SELECTION_SLOT.y - 0.5;
/** The share of the line that is there on its first frame. */
const FIRST_SHARE = 0.1;

/**
 * The line from the criterion down to the slot its choice was made for. It
 * grows once the replacement is seated and touches nothing but the two.
 */
export function CriterionLink({
  frame,
  accent,
  criterionBottom,
}: Readonly<Props>): ReactNode {
  const { drawDuration, strokeWidth, sketch } =
    GraphicThemeHooks.useGraphicProps({ name: "Edge", props: {} });
  const { scale, drawOn } = GraphicThemeHooks.useGraphicMotion();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  if (frame < LINK_CUE) {
    return null;
  }
  const progress = getSteadyProgress({
    frame,
    from: CONTACT_CUE,
    to: Math.min(LINK_COMPLETE_BY, CONTACT_CUE + scale(drawDuration)),
    easing: drawOn.easing,
  });
  const from = criterionBottom + TEXT_GAP;
  const share = FIRST_SHARE + (1 - FIRST_SHARE) * progress;
  return (
    <g data-criterion-link="replacement">
      <SteadyShape
        shape={{
          kind: "line",
          x1: SLOT_CENTER,
          y1: from,
          x2: SLOT_CENTER,
          y2: from + (SLOT_EDGE - from) * share,
        }}
        profile={sketch}
        stroke={accent}
        strokeWidth={scales.stroke(strokeWidth)}
        // Round ends would reach into the letters above.
        strokeLinecap="butt"
      />
    </g>
  );
}
