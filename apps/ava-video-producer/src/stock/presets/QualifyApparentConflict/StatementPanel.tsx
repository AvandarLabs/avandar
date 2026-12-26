import { getCueOpacity } from "../../primitives/getCueOpacity";
import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { useBorderedBox } from "../../primitives/useBorderedBox";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PANEL_WIDTH } from "./conflictLayout.constants";
import { QUESTION_CUE, QUESTION_READ_BY } from "./conflictSchedule";
import type { ConflictLayout } from "./useConflictLayout";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  statementId: string;
  panel: ConflictLayout["panel"];
};

/** The panel of one statement, around the middle its group is moved to. */
export function StatementPanel({
  frame,
  statementId,
  panel,
}: Readonly<Props>): ReactNode {
  const { color, corner } = GraphicThemeHooks.useGraphicTokens();
  const { reveal } = GraphicThemeHooks.useGraphicMotion();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const box = useBorderedBox({
    x: -PANEL_WIDTH / 2,
    y: panel.top,
    width: PANEL_WIDTH,
    height: panel.bottom - panel.top,
    rx: scales.corner(corner.cell),
  });
  return (
    <g
      data-statement-panel={statementId}
      opacity={getCueOpacity({
        frame,
        cue: QUESTION_CUE,
        fullBy: QUESTION_READ_BY,
        step: reveal,
      })}
    >
      <SteadyRect {...box} fill={color.surface} stroke={color.line} />
    </g>
  );
}
