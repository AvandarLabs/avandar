import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CoverCheckedLabel } from "./CoverCheckedLabel";
import type { Input } from "./TeacherLearningCover.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number };
/** Draws the scene's MentorBoard group with fixed authored geometry. */
export function MentorBoard({ input, frame }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const phase =
    frame < 48
      ? input.phaseLabels.cover
      : frame < 104
        ? input.phaseLabels.support
        : input.phaseLabels.return;
  return (
    <>
      <StockRect
        data-teaching-board="true"
        x={592}
        y={300}
        width={316}
        height={118}
        rx={scales.corner(tokens.corner.chip)}
        fill={tokens.color.surface}
        stroke={tokens.color.line}
        strokeWidth={scales.stroke(tokens.stroke.default)}
      />
      <CoverCheckedLabel slotId="session.prompt" />
      <CoverCheckedLabel slotId="session.label" />
      <CoverCheckedLabel slotId="phaseLabels" text={phase} />
      <CoverCheckedLabel slotId="caption" />
    </>
  );
}
