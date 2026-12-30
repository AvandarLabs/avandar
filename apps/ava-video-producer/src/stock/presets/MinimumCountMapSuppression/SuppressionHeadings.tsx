import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { CARD } from "./suppressionPlaces.constants";
import type { Input } from "./MinimumCountMapSuppression.schema";
import type { ReactNode } from "react";

type Props = Pick<Input, "copy" | "labels">;

/** The title, a heading over each half, and the name of each side. */
export function SuppressionHeadings({
  copy: { context, before, after },
  labels,
}: Readonly<Props>): ReactNode {
  const left = { x: CARD.localX, width: 394 };
  const right = { x: CARD.publicX, width: 370 };
  const title = { x: CARD.localX, width: 880, maxLines: 1, y: 28, bottom: 44 };
  const half = { maxLines: 3, y: 58, bottom: 101 };
  const side = { maxLines: 3, y: 122, bottom: 150 };
  const headings = [
    { field: ["copy", "context"], text: context, ...title },
    { field: ["copy", "before"], text: before, ...left, ...half },
    { field: ["copy", "after"], text: after, ...right, ...half },
  ];
  const names = [
    { field: ["labels", "local"], text: labels.local, ...left, ...side },
    { field: ["labels", "public"], text: labels.public, ...right, ...side },
  ];
  const headingType = useRoomyType({ step: "xs", rooms: headings });
  const nameType = useRoomyType({ step: "3xs", rooms: names });
  return [...headings, ...names].map(({ field, ...room }) => {
    const slotId = field.join(".");
    const isName = field[0] === "labels";
    return (
      <RoomyLabel
        key={slotId}
        {...room}
        type={isName ? nameType : headingType}
        fit={{ slotId, fieldPath: field }}
      />
    );
  });
}
