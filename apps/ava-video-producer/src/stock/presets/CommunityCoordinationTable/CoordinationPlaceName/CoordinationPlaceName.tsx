import { StockLabel } from "../../../primitives/StockLabel";
import { COORDINATION_DETAIL_SIZE } from "../CommunityCoordinationTable.constants";
import { getCoordinationLabelFit } from "../coordinationTextFitHelpers";
import type { Input } from "../CommunityCoordinationTable.schema";
import type { ReactNode } from "react";

type Props = {
  place: Input["places"][number];
  index: number;
};

/** Renders the place's name beside its key. */
export function CoordinationPlaceName({
  place,
  index,
}: Readonly<Props>): ReactNode {
  return (
    <StockLabel
      text={place.label}
      x={40}
      y={120 + 108 * index}
      width={280}
      fontSize={COORDINATION_DETAIL_SIZE}
      maxLines={3}
      fit={getCoordinationLabelFit({
        slotId: `places.${index}.label`,
        fieldPath: ["places", index, "label"],
      })}
    />
  );
}
