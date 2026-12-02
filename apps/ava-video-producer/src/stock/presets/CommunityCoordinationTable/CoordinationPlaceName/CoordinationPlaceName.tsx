import { CoordinationLabel } from "../CoordinationLabel";
import { getCoordinationLabelFit } from "../getCoordinationTextFit";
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
    <CoordinationLabel
      text={place.label}
      x={40}
      y={120 + 108 * index}
      width={280}
      fontSize={12}
      maxLines={3}
      fit={getCoordinationLabelFit(`places.${index}.label`, [
        "places",
        index,
        "label",
      ])}
    />
  );
}
