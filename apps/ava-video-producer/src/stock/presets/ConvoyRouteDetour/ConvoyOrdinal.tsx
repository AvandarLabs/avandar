import { MeasuredSvgText } from "../../graphics-common/MeasuredSvgText";
import { STOCK_TEXT_CANVAS } from "../../primitives/stockTextSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  x: number;
  y: number;
  ordinal: number;
  anchor?: "middle";
  slotId: string;
  fieldPath: readonly string[];
};

/** Paints the numbered labels shared by the Convoy copy and map. */
export function ConvoyOrdinal({
  x,
  y,
  ordinal,
  anchor,
  slotId,
  fieldPath,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const role = tokens.text.graphic.value;
  return (
    <MeasuredSvgText
      role="value"
      fit={{
        slotId,
        fieldPath,
        bounds: STOCK_TEXT_CANVAS,
        classicValidation: { policy: "target", text: "" },
      }}
    >
      <text
        x={x}
        y={y}
        fill={tokens.color.accentAlt}
        fontFamily={role.fontFamily}
        fontWeight={role.fontWeight}
        fontSize={role.fontSize}
        textAnchor={anchor}
      >
        {ordinal}
      </text>
    </MeasuredSvgText>
  );
}
