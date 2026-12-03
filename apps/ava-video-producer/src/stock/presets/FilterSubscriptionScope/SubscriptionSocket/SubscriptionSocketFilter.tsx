import { LiteralDataText } from "../../../primitives/LiteralDataText/LiteralDataText";
import { StockRect } from "../../../primitives/StockRect";
import { useStockRawTextSlot } from "../../../primitives/useStockRawTextSlot";
import { translateRawSubscriptionSlot } from "../FilterSubscriptionTextGeometry";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "../FilterSubscriptionScope.schema";
import type { ReactNode } from "react";

type ParentProps = {
  frame: number;
  input: Input;
  accent: string;
};

type Props = {
  input: Readonly<ParentProps>["input"];
  accent: Readonly<ParentProps>["accent"];
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  corner: number;
  socket: number;
};

/** Renders the subscription socket filter in authored paint order. */
export function SubscriptionSocketFilter(options: Readonly<Props>): ReactNode {
  const categorySlot = translateRawSubscriptionSlot(
    useStockRawTextSlot("selectedCategory"),
    options.socket + 16,
    124,
  );
  return (
    <g data-filter="true" data-x={options.socket}>
      <StockRect
        x={options.socket}
        y={102}
        width={250}
        height={32}
        rx={options.corner}
        fill={options.tokens.color.elevated}
        stroke={options.accent}
      />
      <LiteralDataText
        slotContext={categorySlot}
        value={options.input.selectedCategory}
        x={options.socket + 16}
        y={124}
      />
    </g>
  );
}
