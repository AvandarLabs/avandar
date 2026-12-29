import { MeasuredSvgText } from "../../../graphics-common/MeasuredSvgText";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { LETTER_MIDDLE } from "../ballotCopy/ballotCopy.constants";
import type { ReactNode } from "react";

type Props = {
  total: number;
  index: number;
  x: number;
  /** Middle of the row the total stands in. */
  middleY: number;
  isAbstention: boolean;
};

/** The largest type whose digits fit between the lane and its name. */
const MAX_FONT_SIZE = 45;

/** A tally's total, in the highlight for abstentions. */
export function TallyTotal({
  total,
  index,
  x,
  middleY,
  isAbstention,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const { body } = tokens.text.graphic;
  const fontSize = Math.min(body.fontSize, MAX_FONT_SIZE);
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
        y={middleY + LETTER_MIDDLE * fontSize}
        fill={isAbstention ? tokens.color.highlight : tokens.color.text}
        fontSize={fontSize}
        fontFamily={body.fontFamily}
        fontWeight={body.fontWeight}
      >
        {total}
      </text>
    </MeasuredSvgText>
  );
}
