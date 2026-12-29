import type { ShelfPersonProps } from "./shelfPerson.types";
import type { ReactNode } from "react";

/**
 * The hand at the end of a person's working arm. Draw it over the goods while
 * it holds one, and under them while it is on its way to another one.
 */
export function ShelfHand({
  role,
  pose: { hand },
  color,
}: Readonly<ShelfPersonProps>): ReactNode {
  return (
    <circle
      {...{ [`data-${role}-hand`]: "" }}
      cx={hand.x}
      cy={hand.y}
      r={5}
      fill={color}
    />
  );
}
