import { CheckedLabels } from "../../primitives/CheckedLabels/CheckedLabels";
import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./BoundaryRegroupingEffect.schema";
import type { ReactNode } from "react";

type Props = {
  cell: Input["cells"][number];
  index: number;
  showValues: boolean;
  slots: readonly TextSlot[];
};
/** Immutable atomic cells retain their original positions and quantities. */
export function AtomicCell({
  cell,
  index,
  showValues,
  slots,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const x = 60 + cell.column * 120;
  const y = 150 + cell.row * 110;
  return (
    <g>
      <StockRect
        data-atomic-cell={cell.id}
        x={x}
        y={y}
        width={120}
        height={110}
        fill={tokens.color.surface}
        stroke={tokens.color.line}
      />
      <CheckedLabels slots={slots} ids={[`cells.${index}.label`]} />
      {showValues ? (
        <CheckedLabels slots={slots} ids={[`cells.${index}.values`]} />
      ) : undefined}
    </g>
  );
}
