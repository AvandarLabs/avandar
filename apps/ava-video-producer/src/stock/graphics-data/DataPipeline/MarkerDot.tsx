import { Halo } from "../../graphics-common/Halo";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  /** Middle of the dot. */
  x: number;
  /** Middle of the dot. */
  y: number;
  radius: number;
  /** Distance from the dot's middle to the nearest painted edge. */
  room: number;
  color: string;
};

/** How far a glow is still seen, in multiples of its blur. */
const BLUR_REACH = 1.5;

/**
 * The solid dot of a marker with the theme's halo. The halo closes in with
 * the room around the dot and is gone once the dot itself would hide it.
 */
export function MarkerDot({
  x,
  y,
  radius,
  room,
  color,
}: Readonly<Props>): ReactNode {
  const { glow } = GraphicThemeHooks.useGraphicProps({
    name: "Halo",
    props: {},
  });
  const reach = Math.min(
    radius + glow.spread,
    room - Math.max(0, glow.blur) * BLUR_REACH,
  );
  return (
    <>
      {reach > radius ? (
        // `Halo` adds the theme's spread to the radius it is given.
        <Halo cx={x} cy={y} r={reach - glow.spread} color={color} />
      ) : null}
      <circle cx={x} cy={y} r={radius} fill={color} />
    </>
  );
}
