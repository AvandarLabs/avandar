import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getGridLiteralCellLines } from "./getGridLiteralCellLines";
import { GridLiteralLine } from "./GridLiteralLine";
import type { StockTextRectangle } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = {
  value: string;
  x: number;
  y: number;
  cell?: {
    slotPrefix: string;
    fieldPath: ReadonlyArray<string | number>;
    bounds: StockTextRectangle;
  };
};
/** Exact literal data wraps at whole graphemes inside its authored cell. */
export function GridLiteralCell({
  value,
  x,
  y,
  cell,
}: Readonly<Props>): ReactNode {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const lines = getGridLiteralCellLines({ value, role });
  return (
    <g data-raw-grid-value={value} aria-label={value}>
      {lines.map((line, index) => {
        return (
          // prettier-ignore
          // Grapheme wrapping creates fixed text-line slots within
          // one cell. Duplicate literal lines must remain valid.
          // react-doctor-disable-next-line no-array-index-as-key
          <GridLiteralLine key={index}
            value={line}
            fit={cell && {
              slotId: `${cell.slotPrefix}.lines.${index}`,
              fieldPath: cell.fieldPath,
              bounds: cell.bounds,
            }}
            x={x}
            y={y + index * 16}
          />
        );
      })}
    </g>
  );
}
