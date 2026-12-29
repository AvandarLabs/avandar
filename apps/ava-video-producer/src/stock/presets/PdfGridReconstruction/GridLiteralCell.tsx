import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  getGridLiteralCellLines,
  LITERAL_CELL_WRAP_WIDTH,
} from "./getGridLiteralCellLines";
import { GridLiteralLine } from "./GridLiteralLine";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type { StockTextRectangle } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = {
  value: string;
  x: number;
  y: number;
  color?: string;
  /** The width its lines have. */
  wrapWidth?: number;
  cell?: {
    slotPrefix: string;
    fieldPath: ReadonlyArray<string | number>;
    bounds: StockTextRectangle;
  };
};
/** The largest letters that the longest value has room for in a cell. */
const MOST_SIZE = 12;
/** The most lines a value takes, and from one to the next. */
const LINES = { count: 3, height: 16 };

/** The theme's data style, no larger or wider than a cell has room for. */
function _getCellRole({
  role,
  value,
  wrapWidth,
}: Readonly<{
  role: ResolvedTypeStyle;
  value: string;
  wrapWidth: number;
}>): ResolvedTypeStyle {
  const fontSize = Math.min(role.fontSize, MOST_SIZE);
  const { letterSpacing } = role;
  // No letter is wider than the type size.
  const lettersPerLine = Math.max(1, Math.ceil(value.length / LINES.count));
  const free = Math.max(0, wrapWidth / fontSize / lettersPerLine - 1);
  return {
    ...role,
    fontSize,
    letterSpacing: letterSpacing && Math.min(letterSpacing, free),
  };
}

/** Exact literal data wraps at whole graphemes inside its authored cell. */
export function GridLiteralCell({
  value,
  x,
  y,
  color,
  cell,
  wrapWidth = LITERAL_CELL_WRAP_WIDTH,
}: Readonly<Props>): ReactNode {
  const { data } = GraphicThemeHooks.useGraphicTokens().text.graphic;
  const role = _getCellRole({ role: data, value, wrapWidth });
  const lines = getGridLiteralCellLines({ value, role, wrapWidth });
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
            {...{ role, color }}
            fit={cell && {
              slotId: `${cell.slotPrefix}.lines.${index}`,
              fieldPath: cell.fieldPath,
              bounds: cell.bounds,
            }}
            x={x}
            y={y + index * LINES.height}
          />
        );
      })}
    </g>
  );
}
