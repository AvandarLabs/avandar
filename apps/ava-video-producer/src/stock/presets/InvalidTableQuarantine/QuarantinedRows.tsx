import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { QuarantineRowValue } from "./QuarantineRowValue";
import type { ReactNode } from "react";

type Props = {
  rows: readonly string[];
  x: number;
  isReload?: boolean;
  isReplaced?: boolean;
  attemptedRowIndex?: number;
};

function _getRowIdentity({
  index,
  props,
}: Readonly<{ index: number; props: Readonly<Props> }>) {
  if (props.isReload || props.isReplaced) {
    return {
      fieldPath: ["reload", "rows", index],
      slotId: `reload.rows.${index}.${props.isReload ? "incoming" : "committed"}`,
    };
  }
  return index === props.attemptedRowIndex
    ? { fieldPath: ["attempt", "replacement"], slotId: "attempt.replacement" }
    : { fieldPath: ["originalRows", index], slotId: `originalRows.${index}` };
}
/** Literal row occurrences retain empty strings and exact whitespace. */
export function QuarantinedRows(props: Readonly<Props>): ReactNode {
  const { rows, x, isReload = false } = props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <g>
      {rows.map((value, index) => {
        const box = { x, y: 158 + index * 70, width: 520, height: 62 };
        return (
          <g
            key={index}
            data-table-row={isReload ? undefined : index}
            data-raw-value={value}
            data-reload-row={isReload ? index : undefined}
          >
            <StockRect
              {...box}
              fill={tokens.color.surface}
              stroke={tokens.color.line}
            />
            <QuarantineRowValue
              value={value}
              box={box}
              y={195 + index * 70}
              {..._getRowIdentity({ index, props })}
            />
          </g>
        );
      })}
    </g>
  );
}
