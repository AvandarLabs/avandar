import { LiteralDataText } from "../../primitives/LiteralDataText/LiteralDataText";
import { SketchedShape } from "../../primitives/SketchedShape";
import { useStockRawTextSlot } from "../../primitives/useStockRawTextSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  value: string;
  index: number;
};

/** Renders one checked breadcrumb chevron and literal selection level. */
export function DrillBreadcrumbLevel({
  value,
  index,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const slot = useStockRawTextSlot(`selectionPath.${index}`);
  return (
    <g data-breadcrumb-level={index + 1}>
      <SketchedShape
        shape={{ kind: "path", d: `M${392 + index * 266} 106l6 6-6 6` }}
        profile={tokens.sketch.shape}
        fill="none"
        stroke={tokens.color.inactive}
      />
      <LiteralDataText
        slotContext={slot}
        value={value}
        x={408 + index * 266}
        y={116}
      />
    </g>
  );
}
