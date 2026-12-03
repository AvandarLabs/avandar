import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DoseRawText } from "./DoseRawText";
import type { ReactNode } from "react";

type Props = { count: number };

/** The number of participants beside the baseline caption. */
export function BaselineCount({
  count: participantCount,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <DoseRawText slotId="baselineCount" fill={tokens.color.text}>
      <text
        x={415}
        y={60}
        fill={tokens.color.text}
        fontFamily={tokens.text.graphic.label.fontFamily}
        fontWeight={tokens.text.graphic.label.fontWeight}
        fontSize={tokens.text.graphic.label.fontSize}
      >
        {participantCount}
      </text>
    </DoseRawText>
  );
}
