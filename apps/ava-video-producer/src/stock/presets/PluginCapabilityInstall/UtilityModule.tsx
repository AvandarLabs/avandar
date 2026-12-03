import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PluginCheckedText } from "./PluginCheckedText";
import type { ReactNode } from "react";

type Props = { y: number; accent: string };
/** A single named count utility with a fixed operation. */
export function UtilityModule({ y, accent }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <g>
      {" "}
      <StockRect
        data-utility-body=""
        x={508}
        y={y}
        width={379}
        height={100}
        rx={scales.corner(tokens.corner.label)}
        fill={tokens.color.surface}
        stroke={accent}
      />
      <g>
        <PluginCheckedText slotId="utility.label" y={y + 22} />
        <PluginCheckedText slotId="utility.operationLabel" y={y + 76} />
      </g>
    </g>
  );
}
