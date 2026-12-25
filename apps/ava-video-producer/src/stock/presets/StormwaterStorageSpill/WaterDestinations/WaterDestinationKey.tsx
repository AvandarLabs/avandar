import { FIT_TEXT_SIZES } from "../../../primitives/FitText/wrapTextToLines";
import { StockLabel } from "../../../primitives/StockLabel";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  WATER_DESTINATIONS,
  type WaterDestination,
} from "../WaterBalance/waterDestinations.constants";
import { KeyRing } from "./KeyRing";
import type { ReactNode } from "react";

type Props = {
  destination: WaterDestination;
  /** Where it is used: on the scene, in the rail, or in the equation. */
  location: "physical" | "caption" | "equation";
  /** Its middle. */
  x: number;
  y: number;
  color: string;
  /** The edge of a key that has the color of the ground. */
  quietColor: string;
};

/** The radius of a key, for whatever is placed beside one. */
export const KEY_RADIUS = 8;
/** An open key keeps its number clear of its rim. */
const WIDEST_RIM = 1;

/**
 * The number and color of one destination. The same key stands at the water,
 * at its name and at its amount in the equation. Without water to name, the
 * key of the overflow is an open ring.
 */
export function WaterDestinationKey({
  destination,
  location,
  x,
  y,
  color,
  quietColor,
}: Readonly<Props>): ReactNode {
  const { ground } = GraphicThemeHooks.useGraphicTokens().color;
  const hairline = useCappedStroke("hairline");
  const isOpen = color === ground;
  const rim = isOpen ? Math.min(hairline, WIDEST_RIM) : 0;
  const radius = KEY_RADIUS - rim / 2;
  return (
    <g data-water-key={`${location}-${destination}`}>
      <circle cx={x} cy={y} r={radius} fill={color} />
      {isOpen ? (
        <KeyRing {...{ x, y, radius }} strokeWidth={rim} color={quietColor} />
      ) : undefined}
      <StockLabel
        text={String(WATER_DESTINATIONS[destination].number)}
        fit={{
          slotId: `keys.${location}.${destination}`,
          fieldPath: ["copy", destination],
          container: {
            left: x - radius,
            top: y - radius,
            width: 2 * radius,
            height: 2 * radius,
            radius,
            stroke: rim / 2,
          },
        }}
        x={x}
        y={y + 4}
        width={12}
        fontSize={FIT_TEXT_SIZES[0]}
        maxLines={1}
        anchor="middle"
        color={isOpen ? undefined : ground}
      />
    </g>
  );
}
