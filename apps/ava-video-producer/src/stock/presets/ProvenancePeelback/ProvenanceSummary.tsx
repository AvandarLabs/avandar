import { Motion } from "../../../motion";
import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CitationTab } from "./CitationTab";
import { getLocalCopyBoundsWithinCanvas } from "./getLocalCopyBoundsWithinCanvas";
import { SummaryCopy } from "./SummaryCopy";
import type { Input } from "./ProvenancePeelback.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  accent: string;
};
function _getSummaryOrigin({
  frame,
  motion,
}: Readonly<{
  frame: number;
  motion: ReturnType<typeof GraphicThemeHooks.useGraphicMotion>;
}>) {
  const peeling = motion.ramp(
    frame,
    40,
    motion.scale(64),
    motion.travel.easing,
  );
  return {
    x: Motion.mix({ t: peeling, from: 100, to: 64 }),
    y: Motion.mix({ t: peeling, from: 160, to: 96 }),
  };
}

/** Lift the statement while keeping its citation aligned to the sheet edge. */
export function ProvenanceSummary({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const origin = _getSummaryOrigin({ frame, motion });
  const card = { x: 0, y: 0, width: 400, height: 250, rx: scales.corner(3) };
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
      opacity={motion.reveal(frame, 12)}
    >
      <StockRect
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
