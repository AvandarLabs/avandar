import { HabitatCheckedLabel } from "../HabitatCheckedLabel";
import type { Input } from "../HabitatCorridorReconnection.schema";
import type { ReactNode } from "react";

type Props = {
  terms: Array<
    | { label: Input["copy"]["habitat"]; value: string }
    | { label: Input["copy"]["otherLand"]; value: string }
    | { label: Input["copy"]["areaUnit"]; value: string }
  >;
};

const LAND_BALANCE_TERM_SLOTS = [
  { labelSlotId: "copy.habitat", valueSlotId: "landBalance.habitat" },
  { labelSlotId: "copy.otherLand", valueSlotId: "landBalance.otherLand" },
  { labelSlotId: "copy.areaUnit", valueSlotId: "landBoundaryHa" },
] as const;

/** Renders the checked land-balance term labels in authored column order. */
export function HabitatLandBalanceTerms({ terms }: Readonly<Props>): ReactNode {
  return (
    <>
      {terms.map((_term, index) => {
        const pair = LAND_BALANCE_TERM_SLOTS[index];
        return (
          <g key={pair.labelSlotId}>
            <HabitatCheckedLabel slotId={pair.labelSlotId} />
            <HabitatCheckedLabel slotId={pair.valueSlotId} />
          </g>
        );
      })}
    </>
  );
}
