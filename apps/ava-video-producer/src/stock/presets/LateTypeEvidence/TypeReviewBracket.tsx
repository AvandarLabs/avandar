import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { EVIDENCE_CUES } from "./evidenceCues.constants";
import { BRACKET, COLUMN, getRowTop } from "./evidenceLayout.constants";
import type { ReactNode } from "react";

type Props = { numRows: number; frame: number };

/**
 * The bracket that grows from the word's row over the whole column: one value
 * puts all of them under review. It stands left of the column and stays.
 */
export function TypeReviewBracket({
  numRows,
  frame,
}: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const { drawOn } = GraphicThemeHooks.useGraphicMotion();
  const strokeWidth = useCappedStroke("default");
  const { bracket: cue, bracketWhole } = EVIDENCE_CUES;
  const progress = getSteadyProgress({
    frame,
    from: cue,
    to: Math.min(cue + drawOn.duration, bracketWhole),
    easing: drawOn.easing,
  });
  if (progress === 0) {
    return null;
  }
  const bottom = getRowTop(numRows - 1) + COLUMN.height;
  const height =
    COLUMN.height + (bottom - COLUMN.height - COLUMN.top) * progress;
  return (
    <g data-review-bracket="">
      <SteadyShape
        shape={{
          kind: "path",
          d: `M ${BRACKET.x} ${bottom} h ${-BRACKET.width} v ${-height} h ${BRACKET.width}`,
        }}
        profile={sketch.shape}
        stroke={color.highlight}
        strokeWidth={strokeWidth}
      />
    </g>
  );
}
