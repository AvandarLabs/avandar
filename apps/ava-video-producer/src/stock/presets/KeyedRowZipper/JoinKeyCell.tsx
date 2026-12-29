import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { JoinLiteral } from "./JoinLiteral";
import type { ReactNode } from "react";

type Props = {
  value: string;
  x: number;
  y: number;
  side: "left" | "right";
  source: "leftRows" | "rightRows";
  index: number;
  accent: string;
};
/** Key cells face one another and share the result seam when closed. */
export function JoinKeyCell({
  value,
  x,
  y,
  side,
  source,
  index,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const left = side === "left" ? x + 260 : x;
  return (
    <g>
      <StockRect
        data-key-cell={side}
        x={left}
        y={y}
        width={156}
        height={22}
        fill={accent}
        fillOpacity={scales.wash(tokens.alpha.wash)}
      />
      <JoinLiteral
        value={value}
        x={left + 12}
        y={y + 14}
        color={accent}
        fit={{
          slotId: `${source}.${index}.key`,
          fieldPath: [source, index, "key"],
          bounds: { x: left, y, width: 156, height: 22 },
        }}
      />
    </g>
  );
}
