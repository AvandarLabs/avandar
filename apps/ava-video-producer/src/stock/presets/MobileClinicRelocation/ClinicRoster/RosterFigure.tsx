import { Motion } from "../../../../motion";
import { PersonGlyph } from "../../../primitives/PersonGlyph/PersonGlyph";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  /** The middle of the figure. */
  x: number;
  y: number;
  /** The color for whether the person has a slot. */
  status: string;
  /** How far the bookings have come in. Undefined before they are known. */
  bookings: number | undefined;
};

const SIZE = 28;
/** From the middle of the figure up to the point it is placed by. */
const RISE = 1.2;

/**
 * The figure of one person. Everyone looks the same until the bookings are
 * known, and then takes the color of their status.
 */
export function RosterFigure({
  x,
  y,
  status,
  bookings = 0,
}: Readonly<Props>): ReactNode {
  const { inactive } = GraphicThemeHooks.useGraphicTokens().color;
  const color =
    bookings === 0
      ? inactive
      : bookings === 1
        ? status
        : Motion.mixToken({ t: bookings, from: inactive, to: status });
  return <PersonGlyph x={x} y={y - RISE} size={SIZE} color={color} />;
}
