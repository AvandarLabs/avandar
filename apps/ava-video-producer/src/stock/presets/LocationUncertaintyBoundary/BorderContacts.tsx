import { prop } from "@avandar/utils";
import { BorderContact } from "./BorderContact";
import { getContactsFromDisk } from "./getContactsFromDisk";
import type { Input } from "./LocationUncertaintyBoundary.schema";
import type { ReactNode } from "react";

type Props = {
  location: Input["locations"][number];
  districts: Input["districts"];
  /** How much of its radius the circle has on this frame. */
  progress: number;
};

/** What the explained circle covers or touches of the borders by now. */
export function BorderContacts({
  location: { x, y, radius },
  districts,
  progress,
}: Readonly<Props>): ReactNode {
  const contacts = getContactsFromDisk({
    center: [x, y],
    radius: radius * progress,
    polygons: districts.map(prop("polygon")),
  });
  return (
    <g>
      {contacts.map(({ from, to }) => {
        return <BorderContact key={[from, to].join()} {...{ from, to }} />;
      })}
    </g>
  );
}
