import { SketchedShape } from "../../primitives/SketchedShape";
import { STOCK_TEXT_CANVAS } from "../../primitives/stockTextSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DrillLiteralLabel } from "./DrillLiteralLabel";
import type { ReactNode } from "react";

type Props = {
  value: string;
  index: number;
  hasNextLevel: boolean;
};

/** Renders a breadcrumb chevron and its literal selection level. */
export function DrillBreadcrumbLevel({
  value,
  index,
  hasNextLevel,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const x = 408 + index * 266;
  return (
    <g data-breadcrumb-level={index + 1}>
      <SketchedShape
        shape={{ kind: "path", d: `M${392 + index * 266} 106l6 6-6 6` }}
        profile={tokens.sketch.shape}
        fill="none"
        stroke={tokens.color.inactive}
      />
      <DrillLiteralLabel
        slotId={`selectionPath.${index}`}
        fieldPath={["selectionPath", index]}
        value={value}
        x={x}
        y={116}
        width={hasNextLevel ? 250 : STOCK_TEXT_CANVAS.width - x}
      />
    </g>
  );
}
