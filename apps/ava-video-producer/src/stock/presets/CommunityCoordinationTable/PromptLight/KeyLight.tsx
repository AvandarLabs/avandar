import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { LETTER_RADIUS } from "../coordinationPlan/coordinationPlan.constants";
import type { CoordinationLook } from "../coordinationLook/useCoordinationLook";
import type { StagePoint } from "../coordinationPlan/coordinationPlan.types";
import type { ReactNode } from "react";

type Props = {
  placeId: string;
  color: string;

  /** The middles of the keys that light up together. */
  keys: readonly StagePoint[];
  look: CoordinationLook;

  /** From 0 for dark to 1 for fully lit. */
  light: number;
};

/** Lights up the key of the chosen place at its request and on the map. */
export function KeyLight({
  placeId,
  color,
  keys,
  look,
  light,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  return light > 0 ? (
    <g data-prompt-light={placeId} opacity={light}>
      {keys.map(({ x, y }) => {
        return (
          <SteadyShape
            key={`${x} ${y}`}
            shape={{ kind: "circle", cx: x, cy: y, r: LETTER_RADIUS }}
            profile={sketch.shape}
            stroke={color}
            strokeWidth={look.lines.lit}
          />
        );
      })}
    </g>
  ) : null;
}
