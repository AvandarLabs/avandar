import { StockRect } from "../../../primitives/StockRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  width: number;
  height: number;
  angle: number;
  radius: number;
  stroke: string;
};

/** The sheet itself, turned open by `angle` about its centre. */
export function SourceSheet({
  height,
  width,
  angle,
  radius,
  stroke,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <StockRect
      x={0}
      y={0}
      width={width}
      height={height}
      rx={radius}
      fill={tokens.color.surface}
      stroke={stroke}
      transform={`rotate(${angle} ${width / 2} ${height / 2})`}
    />
  );
}
