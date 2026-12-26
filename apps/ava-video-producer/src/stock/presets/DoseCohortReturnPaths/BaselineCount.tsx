import { MeasuredSvgText } from "../../graphics-common/MeasuredSvgText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = { count: number };

/** The number of participants beside the baseline caption. */
export function BaselineCount({
  count: participantCount,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <MeasuredSvgText
      role="label"
      fit={{ slotId: "participants.count", fieldPath: ["participants"] }}
    >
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
    </MeasuredSvgText>
  );
}
