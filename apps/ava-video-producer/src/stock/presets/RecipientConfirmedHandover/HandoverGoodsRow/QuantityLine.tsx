import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { HandoverCheckedRawText } from "../HandoverCheckedRawText";
import type { Input } from "../RecipientConfirmedHandover.schema";
import type { ReactNode } from "react";

type Props = { content: Input["contents"][number]; index: number };

/** Offered units against selected units for one good. */
export function QuantityLine({ content, index }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <HandoverCheckedRawText
      slotId={`contents.${index}.quantity`}
      fill={tokens.color.textMuted}
    >
      <text
        x={40}
        y={239 + index * 80}
        fill={tokens.color.textMuted}
        fontSize={tokens.text.graphic.data.fontSize}
        fontFamily={tokens.text.graphic.data.fontFamily}
        fontWeight={tokens.text.graphic.data.fontWeight}
      >
        {content.offeredUnits} → {content.selectedUnits}
      </text>
    </HandoverCheckedRawText>
  );
}
