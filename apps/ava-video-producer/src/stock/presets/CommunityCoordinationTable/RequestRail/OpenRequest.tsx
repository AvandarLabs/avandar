import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { getRequestLayout } from "../coordinationRailHelpers";
import { PlaceKey } from "../PlaceKey/PlaceKey";
import type { RoomyType } from "../../../primitives/RoomyLabel/roomyLabelHelpers";
import type { CoordinationLook } from "../coordinationLook/useCoordinationLook";
import type { ReactNode } from "react";

type Props = {
  placeId: string;
  index: number;
  caption: string;
  look: CoordinationLook;
  type: RoomyType;
};

/** Says in the authored words, right under its card, that a request is open. */
export function OpenRequest({
  placeId,
  index,
  caption,
  look,
  type,
}: Readonly<Props>): ReactNode {
  const { openKey, openCaption } = getRequestLayout(index);
  return (
    <g data-unassigned-caption={placeId}>
      <PlaceKey
        {...{
          ...openKey,
          look,
          placeIndex: index,
          part: "data-open-place-key",
        }}
        slotId={`places.${index}.unassignedKey`}
        fieldPath={["places", index]}
      />
      <RoomyLabel
        text={caption}
        fit={{
          slotId: "planLabels.unassigned",
          fieldPath: ["planLabels", "unassigned"],
        }}
        {...{ ...openCaption, type }}
      />
    </g>
  );
}
