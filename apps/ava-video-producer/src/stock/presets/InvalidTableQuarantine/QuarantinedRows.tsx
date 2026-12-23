import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { QuarantineRowValue } from "./QuarantineRowValue";
import type { ReactNode } from "react";

type Props = {
  rows: readonly string[];
  x: number;
  isReload?: boolean;
  isReplaced?: boolean;
  attemptedRowIndex?: number;
  /** Reads are blocked, so every row keeps its value to itself. */
  isWithheld: boolean;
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

/**
 * Every row with its exact value, empty strings and whitespace included, or
 * with the same bar in each row while the values are withheld.
 */
export function QuarantinedRows(props: Readonly<Props>): ReactNode {
  const { rows, x, isWithheld, isReload = false } = props;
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
            <SteadyRect
              {...box}
              fill={tokens.color.surface}
              stroke={tokens.color.line}
            />
            <QuarantineRowValue
              value={value}
              box={box}
              y={195 + index * 70}
              isWithheld={isWithheld}
              {..._getRowIdentity({ index, props })}
            />
          </g>
        );
      })}
    </g>
  );
}
