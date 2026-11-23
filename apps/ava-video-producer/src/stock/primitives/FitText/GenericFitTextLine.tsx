import { getTextPresentationFromRun } from "../../../textMetrics/theme/getTextPresentationFromRun";
import type { TextLayoutLine } from "../../../textMetrics/textMetrics.types";
import type { StockTextLayout } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = {
  fitted: StockTextLayout & { profile: "generic" };
  line: Readonly<TextLayoutLine>;
  firstBaseline: number;
};

/** Positions a measured SVG line as a whole around its authored anchor. */
export function GenericFitTextLine({
  fitted,
  line,
  firstBaseline,
}: Readonly<Props>): ReactNode {
  const { slot, style } = fitted;
  const presentation = getTextPresentationFromRun({ style, run: line.run });
  const anchorOffset =
    slot.anchor === "middle"
      ? line.run.advance / 2
      : slot.anchor === "end"
        ? line.run.advance
        : 0;
  return presentation.profile === "generic"
    ? presentation.spans.map((span, index) => {
        return (
          <tspan
            key={`${span.start}:${index}`}
            x={slot.x - anchorOffset + span.x}
            y={slot.y + line.baseline - firstBaseline + span.y}
            fontFamily={span.fontFamily}
            fontWeight={span.fontWeight}
            letterSpacing={span.letterSpacing}
          >
            {span.text}
          </tspan>
        );
      })
    : null;
}
