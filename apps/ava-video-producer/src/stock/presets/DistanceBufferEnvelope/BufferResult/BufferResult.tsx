import { getStagePoint } from "../bufferLayout.constants";
import { useBufferCopies } from "../useBufferCopies/useBufferCopies";
import { BufferCount } from "./BufferCount";
import { ResultCopy } from "./ResultCopy";
import { WaitingSlots } from "./WaitingSlots";
import type { RoomyType } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "../DistanceBufferEnvelope.schema";
import type { BufferPlace } from "../getBufferPlaces";
import type { BufferInks } from "../useBufferInks";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  places: readonly BufferPlace[];
  frame: number;
  inks: BufferInks;
  type: RoomyType;
};

/**
 * The result: empty places that wait, then a copy of every point inside and,
 * with the last landing, their count.
 */
export function BufferResult({
  input,
  places,
  frame,
  inks,
  type,
}: Readonly<Props>): ReactNode {
  const { copies, isCounted } = useBufferCopies({
    places,
    origin: getStagePoint(input.origin),
    frame,
  });
  return (
    <g>
      {isCounted ? (
        <BufferCount
          numInside={copies.length}
          numPlaces={places.length}
          ink={inks.count}
        />
      ) : (
        <WaitingSlots numSlots={places.length} stroke={inks.quiet} />
      )}
      {copies.map((copy) => {
        return copy.hasLeft ? (
          <ResultCopy key={copy.place.location.id} {...{ copy, inks, type }} />
        ) : undefined;
      })}
    </g>
  );
}
