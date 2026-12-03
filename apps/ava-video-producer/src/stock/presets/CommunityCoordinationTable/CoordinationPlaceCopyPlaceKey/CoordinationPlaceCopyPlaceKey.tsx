import { CoordinationCheckedKey } from "../CoordinationCheckedKey";
import type { Input } from "../CommunityCoordinationTable.schema";
import type { getCoordinationPlaceColorFromIndex } from "../getCoordinationPlaceColorFromIndex";
import type { ReactNode } from "react";

type Props = {
  place: Input["places"][number];
  color: ReturnType<typeof getCoordinationPlaceColorFromIndex>;
  index: number;
};

/** Renders the place key with authored geometry. */
export function CoordinationPlaceCopyPlaceKey({
  place,
  color,
  index,
}: Readonly<Props>): ReactNode {
  return (
    <CoordinationCheckedKey
      slotId={`places.${index}.key`}
      dataAttribute="place-key"
      dataValue={place.id}
      fill={color}
    />
  );
}
