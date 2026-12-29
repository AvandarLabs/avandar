import { PaintedFitText } from "../../../primitives/FitText/PaintedFitText/PaintedFitText";
import { getCueOpacity } from "../../../primitives/getCueOpacity";
import { getLastBaselineRise } from "../../../primitives/LabelInRoom/getLastBaselineRise";
import { getLastLineDepthFromLayout } from "../../../primitives/LabelInRoom/getLastLineDepthFromLayout";
import { useLabelInRoom } from "../../../primitives/LabelInRoom/useLabelInRoom";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CRITERION, SLOT_CENTER } from "../selectionLayout";
import { CRITERION_CUE, OPENED_BY, SLOT_CUE } from "../selectionSchedule";
import { useThemedRoom } from "../useThemedRoom";
import { CriterionLink } from "./CriterionLink";
import { SelectionSlot } from "./SelectionSlot";
import type { StockTextLayout } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../RejectAndReplace.schema";
import type { ReactNode } from "react";

type Props = { frame: number; input: Input; accent: string };

/** The criterion's words, how far down they reach, and their type size. */
function useCriterionLabel(text: string): {
  fitted: StockTextLayout | undefined;
  bottom: number;
  fontSize: number;
} {
  const room = useThemedRoom({
    ...CRITERION,
    text,
    x: SLOT_CENTER,
    fontSize: 24,
    maxLines: 3,
    anchor: "middle",
    fit: { slotId: "criterion", fieldPath: ["criterion"] },
  });
  const fitted = useLabelInRoom(room);
  const reach = fitted
    ? getLastBaselineRise(fitted) + getLastLineDepthFromLayout(fitted)
    : 0;
  return { fitted, bottom: room.y + reach, fontSize: room.fontSize };
}

/** The stated criterion over the one slot that both options are held to. */
export function SelectionCriterion({
  frame,
  input: { criterion, showCriterionLink },
  accent,
}: Readonly<Props>): ReactNode {
  const { hero, reveal } = GraphicThemeHooks.useGraphicMotion();
  const { fitted, bottom, fontSize } = useCriterionLabel(criterion);
  const getOpacity = (cue: number): number => {
    const step = { duration: hero, easing: reveal.easing };
    return getCueOpacity({ frame, cue, fullBy: OPENED_BY, step });
  };
  return (
    <g>
      <g opacity={getOpacity(CRITERION_CUE)} aria-label={criterion}>
        <PaintedFitText fitted={fitted} />
      </g>
      <SelectionSlot opacity={getOpacity(SLOT_CUE)} />
      {showCriterionLink && fitted ? (
        <CriterionLink
          {...{ frame, accent, fontSize }}
          criterionBottom={bottom}
        />
      ) : null}
    </g>
  );
}
