import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "./BoundaryRegroupingEffect.schema";
import type { ReactNode } from "react";

type Props = {
  cells: Input["cells"];
  cellIds: readonly string[];
  x: number;
  y: number;
  color: string;
};

const SQUARE = 10;

/** A small map of all squares with those of one zone filled. */
export function ZoneFootprint({
  cells,
  cellIds,
  x,
  y,
  color,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <g data-footprint-cells={cellIds.join(",")}>
      {cells.map(({ id, column, row }) => {
        return (
          <rect
            key={id}
            x={x + column * SQUARE}
            y={y + row * SQUARE}
            width={SQUARE - 1}
            height={SQUARE - 1}
            fill={cellIds.includes(id) ? color : tokens.color.surface}
          />
        );
      })}
    </g>
  );
}
