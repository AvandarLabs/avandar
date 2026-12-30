import { Motion } from "../../../motion";
import { PaintedFitText } from "../../primitives/FitText/PaintedFitText/PaintedFitText";
import { getCueOpacity } from "../../primitives/getCueOpacity";
import { getProgressFromCue } from "../../primitives/getProgressFromCue";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CENTER_X, PANEL_REACH, PANEL_WIDTH } from "./conflictLayout.constants";
import {
  CLAIMS_CUE,
  CLAIMS_READ_BY,
  MAX_CLAIM_STEP,
  PANELS_PART,
  PANELS_SETTLED,
} from "./conflictSchedule";
import { StatementPanel } from "./StatementPanel";
import type { Input } from "./QualifyApparentConflict.schema";
import type { ConflictLayout } from "./useConflictLayout";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  accent: string;
  statement: Input["statements"][number];
  index: number;
  layout: ConflictLayout;
};

/** Frames between the first pair and the second. */
const CLAIM_STAGGER_FRAMES = 6;

/** The middle of a panel, which moves outward once both claims are read. */
function usePanelCenter({
  frame,
  index,
  openingReach,
}: Readonly<{ frame: number; index: number; openingReach: number }>): number {
  const { easing } = GraphicThemeHooks.useGraphicMotion().travel;
  const reach = Motion.mix({
    t: getProgressFromCue({
      frame,
      cue: PANELS_PART,
      to: PANELS_SETTLED,
      easing,
    }),
    from: openingReach,
    to: PANEL_REACH,
  });
  return CENTER_X + (index === 0 ? -reach : reach);
}

/** The frame a claim and its context show on: both at once at stagger 0. */
function useClaimCue(index: number): number {
  const { scaleStagger } = GraphicThemeHooks.useGraphicMotion();
  const step = scaleStagger(CLAIM_STAGGER_FRAMES);
  // A tempo of 0 leaves no number to space them by.
  return (
    CLAIMS_CUE +
    index * (Number.isNaN(step) ? 0 : Math.min(MAX_CLAIM_STEP, step))
  );
}

/**
 * A panel that is empty at first and then shows a claim and its own context
 * as one, so that neither is ever read without the other.
 */
export function ContextStatement({
  frame,
  accent,
  statement,
  index,
  layout,
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const { reveal } = GraphicThemeHooks.useGraphicMotion();
  const { claim, context } = layout.pairs[index];
  const x = usePanelCenter({ frame, index, ...layout });
  const cue = useClaimCue(index);
  return (
    <g data-statement={statement.id} transform={`translate(${x} 0)`}>
      <StatementPanel
        frame={frame}
        statementId={statement.id}
        panel={layout.panel}
      />
      <g
        opacity={getCueOpacity({
          frame,
          cue,
          fullBy: CLAIMS_READ_BY,
          step: reveal,
        })}
      >
        <PaintedFitText fitted={claim.fitted} position={{ x: 0, y: claim.y }} />
        <g {...{ [`data-context-${index}`]: true }} data-y={context.y}>
          <PaintedFitText
            fitted={context.fitted}
            position={{ x: 0, y: context.y }}
            color={index === 0 ? accent : color.positive}
          />
        </g>
      </g>
    </g>
  );
}
