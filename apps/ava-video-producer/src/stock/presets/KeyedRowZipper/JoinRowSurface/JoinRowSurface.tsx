import { StockRect } from "../../../primitives/StockRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { getJoinRowLayoutFromInputAndFrame } from "../getJoinRowLayoutFromInputAndFrame";
import type { Input } from "../KeyedRowZipper.schema";
import type { ReactNode } from "react";

type Props = {
  side: "left" | "right";
  row: Input["leftRows"][number];
  layout: ReturnType<typeof getJoinRowLayoutFromInputAndFrame>;
  accent: string;
};

/** Renders the side with authored geometry. */
export function JoinRowSurface({
  side,
  row,
  layout,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <StockRect
      data-side={side}
      data-result-key={
        side === "left" && !layout.isContext ? row.key : undefined
      }
      data-context-key={layout.isContext ? row.key : undefined}
      x={layout.x}
      y={layout.y}
      width={416}
      height={layout.height}
      rx={scales.corner(tokens.corner.chip)}
      fill={tokens.color.surface}
      stroke={layout.isContext ? tokens.color.line : accent}
    />
  );
}
