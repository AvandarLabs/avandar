import { PlacedLabel } from "../../primitives/RoomyLabel/PlacedLabel";
import { CELLS, getRowTop, KEY_COLUMN } from "./chargePlaceHelpers";
import { ContextCell } from "./ContextCell";
import { MismatchNotch } from "./MismatchNotch";
import { useContextRow } from "./useContextRow";
import type { RoomyType } from "../../primitives/RoomyLabel/roomyLabelHelpers";
import type { Input } from "./ChargeReferenceAlignment.schema";
import type { CONTEXT_FIELDS } from "./CONTEXT_FIELDS.constants";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  accent: string;
  field: (typeof CONTEXT_FIELDS)[number][0];
  copyKey: (typeof CONTEXT_FIELDS)[number][1];
  index: number;
  type: RoomyType;
};

/**
 * One field of both sources. An equal reference value moves up to the billed
 * one, and a different one stays where it is, with a notch in the gap.
 */
export function ContextRow({
  type,
  copyKey,
  ...row
}: Readonly<Props>): ReactNode {
  const { input, field, index } = row;
  const { isMatched, isCompared, referenceX, outlines } = useContextRow(row);
  const top = getRowTop(index);
  return (
    <g data-context-field={field} data-context-match={isMatched}>
      <PlacedLabel
        text={input.copy[copyKey]}
        {...{ ...KEY_COLUMN, type, maxLines: 2, y: top + 14 }}
        middle={top + CELLS.height / 2}
        bottom={top + CELLS.height + 2}
        fit={{ slotId: `copy.${copyKey}`, fieldPath: ["copy", copyKey] }}
      />
      <ContextCell
        source="invoice"
        {...{ field, index, ...outlines.invoice }}
        x={CELLS.billedX}
        value={String(input.invoice[field])}
      />
      <ContextCell
        source="reference"
        {...{ field, index, ...outlines.reference }}
        x={referenceX}
        value={String(input.reference[field])}
      />
      {isCompared && !isMatched ? (
        <MismatchNotch {...{ field, index }} />
      ) : null}
    </g>
  );
}
