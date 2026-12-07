import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SourceContextValue } from "./SourceContextValue";
import type { ReactNode } from "react";

type Props = {
  field: string;
  x: number;
  y: number;
  value: string;
  stroke: string;
  isReference?: boolean;
};
/** Full literal value retained inside one source's context window. */
export function SourceContextCell({
  field,
  x,
  y,
  value,
  stroke,
  isReference = false,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const box = { x, y: y - 7, width: 330, height: 31 };
  const radius = scales.corner(tokens.corner.chip);
  return (
    <g>
      <StockRect
        data-invoice-window={isReference ? undefined : field}
        data-reference-window={isReference ? field : undefined}
        {...box}
        rx={radius}
        fill={tokens.color.surface}
        stroke={stroke}
      />
      <SourceContextValue
        {...{ box, radius, value, field }}
        y={y + 13}
        source={isReference ? "reference" : "invoice"}
      />
    </g>
  );
}
