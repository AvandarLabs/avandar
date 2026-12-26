import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { HeadingAbove } from "../HeadingAbove";
import { RESULT_CUE } from "../reviewCues.constants";
import { PANEL } from "../reviewLayout.constants";
import { ChoiceMark } from "./ChoiceMark";
import { OpenBracket } from "./OpenBracket";
import { ResultRows } from "./ResultRows";
import type { Input } from "../PdfNearestLabelReview.schema";
import type { ReactNode } from "react";

/** The room of the heading, between the cards and the panel. */
const HEADING = {
  ...{ x: PANEL.x, width: PANEL.width },
  ...{ y: 390, bottom: 430, maxLines: 3 },
};

/** What a person made of the figure, or that nobody has decided yet. */
export function ReviewResult({
  input,
  frame,
  accent,
}: Readonly<{ input: Input; frame: number; accent: string }>): ReactNode {
  const { color, corner } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = useCappedStroke("hairline");
  const isOpen = input.reviewedLabelId === null;
  return (
    <g data-unresolved={isOpen} data-chosen-label={input.reviewedLabelId}>
      <CueFadeIn frame={frame} {...RESULT_CUE}>
        <HeadingAbove
          {...HEADING}
          text={input.copy.result}
          fit={{ slotId: "copy.result", fieldPath: ["copy", "result"] }}
        />
        <SteadyRect
          data-extracted-row="true"
          data-original-x={input.figure.x}
          data-original-y={input.figure.y}
          {...PANEL}
          rx={scales.corner(corner.chip)}
          fill={color.surface}
          stroke={color.line}
          strokeWidth={strokeWidth}
        />
        <ResultRows input={input} />
      </CueFadeIn>
      {isOpen ? (
        <OpenBracket {...{ frame, accent }} />
      ) : (
        <ChoiceMark {...{ input, frame, accent }} />
      )}
    </g>
  );
}
