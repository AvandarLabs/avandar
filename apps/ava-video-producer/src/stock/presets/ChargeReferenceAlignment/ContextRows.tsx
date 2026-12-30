import { useFittingType } from "../../primitives/RoomyLabel/useFittingType";
import { CELLS, getRowTop, KEY_COLUMN } from "./chargePlaceHelpers";
import { CONTEXT_FIELDS } from "./CONTEXT_FIELDS.constants";
import { ContextRow } from "./ContextRow";
import type { Input } from "./ChargeReferenceAlignment.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; accent: string };

/** Every field that has to be the same, compared from the top down. */
export function ContextRows(props: Readonly<Props>): ReactNode {
  const { copy } = props.input;
  const type = useFittingType({
    step: "3xs",
    rooms: CONTEXT_FIELDS.map(([, copyKey], index) => {
      const top = getRowTop(index);
      return {
        text: copy[copyKey],
        width: KEY_COLUMN.width,
        maxLines: 2,
        y: top + 14,
        bottom: top + CELLS.height + 2,
      };
    }),
  });
  return (
    <g>
      {CONTEXT_FIELDS.map(([field, copyKey], index) => {
        return (
          <ContextRow
            key={field}
            {...{ ...props, field, copyKey, index, type }}
          />
        );
      })}
    </g>
  );
}
