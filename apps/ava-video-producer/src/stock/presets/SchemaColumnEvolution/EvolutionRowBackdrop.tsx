import { SketchedShape } from "../../primitives/SketchedShape";
import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { EVOLUTION_TABLE } from "./EvolutionTableGeometry.constants";
import type { ReactNode } from "react";

type Props = {
  id: string;
  x: number;
  y: number;
  expansion: number;
  accent: string;
  isLater: boolean;
};
/** Persistent row body with a distinct later-generation edge. */
export function EvolutionRowBackdrop({
  id,
  x,
  y,
  expansion,
  accent,
  isLater,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <g>
      <StockRect
        data-record-body={id}
        x={x}
        y={y}
        width={
          EVOLUTION_TABLE.originalWidth + EVOLUTION_TABLE.addedWidth * expansion
        }
        height={EVOLUTION_TABLE.rowHeight}
        rx={scales.corner(tokens.corner.chip)}
        fill={tokens.color.surface}
        stroke={isLater ? accent : tokens.color.line}
      />
      {isLater ? (
        <SketchedShape
          shape={{
            kind: "path",
            d: `M${x + EVOLUTION_TABLE.laterNotchOffset} ${y + 8} V${y + 52}`,
          }}
          profile={tokens.sketch.shape}
          data-later-notch=""
          stroke={accent}
          strokeWidth={scales.stroke(tokens.stroke.emphasis)}
        />
      ) : null}
    </g>
  );
}
