import { MeasuredSvgText } from "../../../graphics-common/MeasuredSvgText";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "../RecipientConfirmedHandover.schema";
import type { ReactNode } from "react";

type Props = { content: Input["contents"][number]; index: number };

/** Offered units against selected units for one good. */
export function QuantityLine({ content, index }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <MeasuredSvgText
      role="data"
      fit={{
        slotId: `contents.${index}.quantity`,
        fieldPath: ["contents", index, "offeredUnits"],
      }}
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
    </MeasuredSvgText>
  );
}
