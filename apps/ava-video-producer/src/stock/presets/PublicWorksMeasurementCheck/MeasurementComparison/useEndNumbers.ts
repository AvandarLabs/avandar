import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import type { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import type { Input } from "../PublicWorksMeasurementCheck.schema";
import type { ComparisonPlaces } from "./getComparisonPlaces";
import type { ComponentProps } from "react";

type EndNumber = ComponentProps<typeof RoomyLabel>;

/** The height of the two numbers, and their distance from the bracket. */
const NUMBER = { y: 318, maxLines: 1, bottom: 325 };
const GAP = 8;
/** The stage without its margins. */
const STAGE = { left: 48, right: 912 };

/**
 * The two lengths as numbers, each on the outer side of its own end. Both have
 * the size that the longer one has room for.
 */
export function useEndNumbers({
  input: { observation, specification },
  places,
}: Readonly<{ input: Input; places: ComparisonPlaces }>): {
  observed: EndNumber;
  promised: EndNumber;
} {
  const leftX = places.left - GAP;
  const rightX = places.right + GAP;
  const left = {
    ...NUMBER,
    x: leftX,
    width: leftX - STAGE.left,
    anchor: "end" as const,
  };
  const right = { ...NUMBER, x: rightX, width: STAGE.right - rightX };
  const observed = {
    ...(places.isObservedLeft ? left : right),
    text: String(observation.length),
  };
  const promised = {
    ...(places.isObservedLeft ? right : left),
    text: String(specification.length),
  };
  const type = useRoomyType({ step: "2xl", rooms: [observed, promised] });
  return {
    observed: {
      ...observed,
      type,
      fit: {
        slotId: "observation.length",
        fieldPath: ["observation", "length"],
      },
    },
    promised: {
      ...promised,
      type,
      fit: {
        slotId: "specification.length",
        fieldPath: ["specification", "length"],
      },
    },
  };
}
