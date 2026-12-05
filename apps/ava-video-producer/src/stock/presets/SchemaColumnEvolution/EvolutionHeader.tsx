import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { EvolutionHeaderLabels } from "./EvolutionHeaderLabels";
import type { Input } from "./SchemaColumnEvolution.schema";
import type { ReactNode } from "react";

type Props = { input: Input; x: number; expansion: number; accent: string };
/** The additional header opens from the retained field's seam. */
export function EvolutionHeader({
  input,
  x,
  expansion,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const original = { x, y: 145, width: 520, height: 65 };
  const added = { x: x + 520, y: 145, width: 260, height: 65 };
  const radius = scales.corner(tokens.corner.cell);
  return (
    <g>
      <StockRect
        data-original-header=""
        {...original}
        rx={radius}
        fill={tokens.color.surface}
        stroke={tokens.color.line}
      />
      <StockRect
        data-added-header=""
        {...added}
        width={added.width * expansion}
        fill={accent}
        fillOpacity={scales.wash(tokens.alpha.wash)}
        stroke={accent}
      />
      <EvolutionHeaderLabels
        fields={input.fields}
        {...{ original, added, radius, expansion }}
      />
    </g>
  );
}
