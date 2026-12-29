import { BufferRow } from "./BufferRow";
import type { BufferPlace } from "../getBufferPlaces";
import type { ComponentProps, ReactNode } from "react";

type Props = Omit<ComponentProps<typeof BufferRow>, "place"> & {
  places: readonly BufferPlace[];
};

/**
 * The complete table of supplied locations. It never changes, whatever the
 * circle makes of them.
 */
export function BufferRows({ places, ...row }: Readonly<Props>): ReactNode {
  return places.map((place) => {
    return <BufferRow key={place.location.id} {...{ place, ...row }} />;
  });
}
