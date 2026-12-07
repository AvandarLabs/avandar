import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { AtomicCellValues } from "./AtomicCellValues";
import type { Input } from "./BoundaryRegroupingEffect.schema";
import type { ReactNode } from "react";

type Props = {
  cell: Input["cells"][number];
  index: number;
  showValues: boolean;
};
/** Immutable atomic cells retain their original positions and quantities. */
export function AtomicCell({
  cell,
  index,
  showValues,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const x = 60 + cell.column * 120,
    y = 150 + cell.row * 110;
  const ownCell = { x: x + 0.5, y: y + 0.5, width: 119, height: 109 };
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
      <LabelSlots
        labels={[[cell.label, x + 10, y + 25, 100, 12, 4]]}
        fits={[
          {
            slotId: `cells.${index}.label`,
            fieldPath: ["cells", index, "label"],
            bounds: ownCell,
          },
        ]}
      />
      {showValues ? (
        <AtomicCellValues {...{ cell, index, x, y, ownCell }} />
      ) : undefined}
    </g>
  );
}
