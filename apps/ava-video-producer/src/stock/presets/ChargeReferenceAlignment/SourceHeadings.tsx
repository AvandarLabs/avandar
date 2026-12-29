import { FittedLabel } from "../../primitives/RoomyLabel/FittedLabel";
import { CELLS } from "./chargePlaceHelpers";
import type { Input } from "./ChargeReferenceAlignment.schema";
import type { ReactNode } from "react";

/** The name of each source over its values, and where the reference is from. */
export function SourceHeadings({
  input,
}: Readonly<{ input: Input }>): ReactNode {
  const { width } = CELLS;
  return (
    <g>
      {(["invoice", "reference"] as const).map((source) => {
        return (
          <FittedLabel
            key={source}
            text={input.copy[source]}
            fieldPath={["copy", source]}
            step="md"
            x={source === "invoice" ? CELLS.billedX : CELLS.outX}
            {...{ y: 78, bottom: 115, width, maxLines: 3 }}
          />
        );
      })}
      <FittedLabel
        text={input.reference.sourceLabel}
        fieldPath={["reference", "sourceLabel"]}
        step="3xs"
        {...{ x: CELLS.outX, y: 326, bottom: 366, width, maxLines: 3 }}
      />
    </g>
  );
}
