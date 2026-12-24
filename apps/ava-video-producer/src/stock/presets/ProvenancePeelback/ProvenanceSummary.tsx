import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CitationTab } from "./CitationTab";
import { getLocalCopyBoundsWithinCanvas } from "./getLocalCopyBoundsWithinCanvas";
import { getPeelbackScheduleFromMotion } from "./getPeelbackScheduleFromMotion";
import {
  CLAIM,
  getClaimOriginFromFrame,
} from "./getSourceSheetGeometryFromSelectionAndFrame";
import { SummaryCopy } from "./SummaryCopy";
import { usePeelbackOpacity } from "./usePeelbackOpacity";
import type { Input } from "./ProvenancePeelback.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  accent: string;
};
/** The claim, in front of the sheets, with its citation mark. */
export function ProvenanceSummary({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const origin = getClaimOriginFromFrame({ frame, motion });
  const { getOpacity } = usePeelbackOpacity(frame);
  const { width, height } = CLAIM;
  const card = { x: 0, y: 0, width, height, rx: scales.corner(3) };
  const inset = card.rx + 0.5;
  const bounds = getLocalCopyBoundsWithinCanvas(
    {
      x: inset,
      y: 0.5,
      width: card.width - 2 * inset,
      height: card.height - 1,
    },
    origin,
  );
  return (
    <g
      data-summary-strip="statement"
      transform={`translate(${origin.x} ${origin.y})`}
      opacity={getOpacity(getPeelbackScheduleFromMotion(motion).claim)}
    >
      <SteadyRect
        {...card}
        fill={tokens.color.elevated}
        stroke={tokens.color.line}
      />
      <SummaryCopy summary={input.summary} accent={accent} bounds={bounds} />
      <CitationTab
        label={input.citationLabel}
        frame={frame}
        accent={accent}
        origin={origin}
      />
    </g>
  );
}
