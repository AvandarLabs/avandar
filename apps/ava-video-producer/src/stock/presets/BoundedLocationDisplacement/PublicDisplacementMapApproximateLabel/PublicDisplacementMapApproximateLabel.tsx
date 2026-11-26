import { Text } from "../../../graphics-common/Text";
import { CheckedLabels } from "../../../primitives/CheckedLabels/CheckedLabels";
import { getStockRawTextSlot } from "../../../primitives/stockTextSlots";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../BoundedLocationDisplacement.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  slots: readonly TextSlot[];
};

/** Renders the approximate label with authored geometry. */
export function PublicDisplacementMapApproximateLabel({
  input,
  slots,
}: Readonly<Props>): ReactNode {
  return (
    <>
      {input.locations.map((location, index) => {
        const indexSlot = getStockRawTextSlot(
          slots,
          `locations.${index}.approximateIndex`,
        );
        return (
          <g key={location.id} data-approximate-label={location.id}>
            <Text
              x={485}
              y={440 + index * 52}
              role="data"
              slotContext={indexSlot}
            >
              {index + 1}·
            </Text>
            <CheckedLabels
              slots={slots}
              ids={[
                `locations.${index}.label`,
                `locations.${index}.approximate`,
              ]}
            />
          </g>
        );
      })}
    </>
  );
}
