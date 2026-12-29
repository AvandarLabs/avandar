import { HULL } from "../envelopeGeometryHelpers";
import type { AddressPlate } from "../getAddressPlates";
import type { ReactNode } from "react";

type Props = {
  id: string;
  plates: readonly AddressPlate[];
  /** How much of the address shows, from 0 to 1. */
  addressOpacity: number;
  children: ReactNode;
};

/** Luminance values of the mask. Neither one is ever painted. */
const MASK_SHOWN = "white";
const MASK_HIDDEN = "black";
/** Room around the hull for the outlines of the closed flaps. */
const MARGIN = 100;
const AREA = {
  x: -MARGIN,
  y: -MARGIN,
  width: HULL.width + 2 * MARGIN,
  height: HULL.height + 2 * MARGIN,
};

/**
 * Takes the flaps away under the address as it comes in, so that no seam runs
 * through a line of it when a theme's plates let through what is under them.
 */
export function ClearOfAddress({
  id,
  plates,
  addressOpacity,
  children,
}: Readonly<Props>): ReactNode {
  if (plates.length === 0 || addressOpacity === 0) {
    return children;
  }
  return (
    <g mask={`url(#${id})`}>
      <mask id={id} maskUnits="userSpaceOnUse" {...AREA}>
        <rect {...AREA} fill={MASK_SHOWN} />
        {plates.map(({ field, box }) => {
          return (
            <rect
              key={field}
              {...box}
              fill={MASK_HIDDEN}
              fillOpacity={addressOpacity}
            />
          );
        })}
      </mask>
      {children}
    </g>
  );
}
