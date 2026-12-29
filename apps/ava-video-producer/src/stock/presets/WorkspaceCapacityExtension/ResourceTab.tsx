import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { getTabX } from "./capacityPlaceHelpers";
import { TabCard } from "./TabCard";
import { getNameRoom, getNumberRoom } from "./tabRoomHelpers";
import type { RoomyType } from "../../primitives/RoomyLabel/roomyLabelHelpers";
import type { ReactNode } from "react";

type Props = {
  resource: { id: string; label: string };
  collection: "existingResources" | "requestedResources";
  /** Which one of its collection it is. */
  index: number;
  /** The place it has, or is waiting for. */
  place: number;
  y: number;
  isSeated: boolean;
  isNamed: boolean;
  types: { number: RoomyType; name: RoomyType };
  accent: string;
};

/** The data marks of a tab that is there, or of one that asks for a place. */
function _getTabMarks({
  resource,
  collection,
  isSeated,
}: Readonly<Pick<Props, "resource" | "collection" | "isSeated">>) {
  return collection === "existingResources"
    ? { "data-existing-resource": resource.id }
    : {
        "data-request-resource": resource.id,
        "data-request-state": isSeated ? "seated" : "pending",
      };
}

/** A resource with the number of its place and, if wanted, its whole name. */
export function ResourceTab({
  resource,
  collection,
  index,
  place,
  isNamed,
  types,
  ...pose
}: Readonly<Props>): ReactNode {
  const { y, isSeated } = pose;
  const x = getTabX(place);
  const card = isSeated ? "surface" : "copy";
  const path = [collection, index];
  return (
    <g {..._getTabMarks({ resource, collection, isSeated })}>
      <TabCard {...{ ...pose, x, id: resource.id }} />
      <RoomyLabel
        {...{ ...getNumberRoom({ place, y }), card, type: types.number }}
        x={x + 10}
        fit={{ slotId: `${path.join(".")}.index`, fieldPath: path }}
      />
      {isNamed ? (
        <RoomyLabel
          {...{ ...getNameRoom({ name: resource.label, y }), card }}
          type={types.name}
          x={x + 5}
          fit={{
            slotId: `${path.join(".")}.label`,
            fieldPath: [...path, "label"],
          }}
        />
      ) : null}
    </g>
  );
}
