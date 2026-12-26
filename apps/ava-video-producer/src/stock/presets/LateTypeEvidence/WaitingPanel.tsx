import { CueFadeIn } from "../../primitives/CueFadeIn/CueFadeIn";
import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { EVIDENCE_CUES } from "./evidenceCues.constants";
import { COLUMN } from "./evidenceLayout.constants";
import type { ReactNode } from "react";

type Props = { numRows: number; frame: number; accent: string };

/** From the edge of the panel to the cells in it. */
const PADDING = 8;

/** The open panel in which a held import waits for its review. */
export function WaitingPanel({
  numRows,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const { dash } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("hairline");
  const stroke = useQuietLineColor({ accent, on: "ground" });
  const gap = COLUMN.pitch - COLUMN.height;
  return (
    <CueFadeIn
      frame={frame}
      cue={EVIDENCE_CUES.decision}
      last={EVIDENCE_CUES.decisionRead}
      step="reveal"
    >
      <SteadyRect
        data-waiting-panel=""
        x={COLUMN.result - PADDING}
        y={COLUMN.top - PADDING}
        width={COLUMN.width + 2 * PADDING}
        height={numRows * COLUMN.pitch - gap + 2 * PADDING}
        fill="none"
        {...{ stroke, strokeWidth }}
        strokeDasharray={dash.pending.join(" ")}
      />
    </CueFadeIn>
  );
}
