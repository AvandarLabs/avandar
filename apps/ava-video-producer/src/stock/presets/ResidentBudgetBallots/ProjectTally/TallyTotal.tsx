import { MeasuredSvgText } from "../../../graphics-common/MeasuredSvgText";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  total: number;
  index: number;
  x: number;
  y: number;
  isAbstention: boolean;
};
/** A tally's total, in the highlight for abstentions. */
export function TallyTotal({
  total,
  index,
  x,
  y,
  isAbstention,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <MeasuredSvgText
      role="body"
      fit={{
        slotId: isAbstention ? "abstained.total" : `projects.${index}.total`,
        fieldPath: ["ballots"],
      }}
    >
      <text
        x={x}
        y={y}
        fill={isAbstention ? tokens.color.highlight : tokens.color.text}
        fontSize={tokens.text.graphic.body.fontSize}
        fontFamily={tokens.text.graphic.body.fontFamily}
        fontWeight={tokens.text.graphic.body.fontWeight}
      >
        {total}
      </text>
    </MeasuredSvgText>
  );
}
