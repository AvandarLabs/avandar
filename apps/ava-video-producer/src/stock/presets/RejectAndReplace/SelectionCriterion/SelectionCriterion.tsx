import { PaintedFitText } from "../../../primitives/FitText/PaintedFitText/PaintedFitText";
import { getLastBaselineRise } from "../../../primitives/LabelInRoom/getLastBaselineRise";
import { getLastLineDepthFromLayout } from "../../../primitives/LabelInRoom/getLastLineDepthFromLayout";
import { useLabelInRoom } from "../../../primitives/LabelInRoom/useLabelInRoom";
import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getCueOpacity } from "../getCueOpacity";
import { CRITERION, SELECTION_SLOT, SLOT_CENTER } from "../selectionLayout";
import { CRITERION_CUE, OPENED_BY, SLOT_CUE } from "../selectionSchedule";
import { CriterionLink } from "./CriterionLink";
import type { StockTextLayout } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../RejectAndReplace.schema";
import type { ReactNode } from "react";

type Props = { frame: number; input: Input; accent: string };

/** The criterion's words and how far down its letters reach. */
function useCriterionLabel(text: string): {
  fitted: StockTextLayout | undefined;
  bottom: number;
} {
  const fitted = useLabelInRoom({
    ...CRITERION,
    text,
    x: SLOT_CENTER,
    fontSize: 24,
    maxLines: 3,
    anchor: "middle",
    fit: { slotId: "criterion", fieldPath: ["criterion"] },
  });
  const reach = fitted
    ? getLastBaselineRise(fitted) + getLastLineDepthFromLayout(fitted)
    : 0;
  return { fitted, bottom: CRITERION.y + reach };
}

/** The stated criterion over the one slot that both options are held to. */
export function SelectionCriterion({
  frame,
  input: { criterion, showCriterionLink },
  accent,
}: Readonly<Props>): ReactNode {
  const { color, corner } = GraphicThemeHooks.useGraphicTokens();
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const { hero, reveal } = GraphicThemeHooks.useGraphicMotion();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { fitted, bottom } = useCriterionLabel(criterion);
  const getOpacity = (cue: number): number => {
    const step = { duration: hero, easing: reveal.easing };
    return getCueOpacity({ frame, cue, fullBy: OPENED_BY, step });
  };
  return (
    <g>
      <g opacity={getOpacity(CRITERION_CUE)} aria-label={criterion}>
        <PaintedFitText fitted={fitted} />
      </g>
      <g data-selection-slot="shared">
        <SteadyRect
          {...SELECTION_SLOT}
          rx={scales.corner(corner.panel)}
          fill="none"
          stroke={color.line}
          strokeDasharray={atomic.dash.spaced.join(" ")}
          opacity={getOpacity(SLOT_CUE)}
        />
      </g>
      {showCriterionLink && fitted ? (
        <CriterionLink frame={frame} accent={accent} criterionBottom={bottom} />
      ) : null}
    </g>
  );
}
