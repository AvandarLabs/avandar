import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SIGN } from "./displacementPlaces.constants";
import type { ReactNode } from "react";

type Props = {
  x: number;
  y: number;
  /** Whether it is not moved yet, moved, or given out. */
  state: "open" | "moved" | "given";
  accent: string;
  /** Wider than usual where it goes around another one on its place. */
  radius?: number;
  [data: `data-${string}`]: string | undefined;
};

/**
 * The sign of a moved place: a ring where only the local side knows it, and
 * full once it is given out. It is the same on both maps and in both lists.
 */
export function PlaceSign({
  x,
  y,
  state,
  accent,
  radius = SIGN.radius,
  ...data
}: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = Math.min(useCappedStroke("default"), SIGN.line);
  const quiet = useQuietLineColor({ accent, on: "ground" });
  const isAround = radius > SIGN.radius;
  const fill = state === "given" ? accent : color.ground;
  return (
    <SteadyShape
      {...data}
      shape={{ kind: "circle", cx: x, cy: y, r: radius }}
      profile={sketch.shape}
      fill={isAround ? "none" : fill}
      stroke={state === "open" ? quiet : accent}
      strokeWidth={strokeWidth}
    />
  );
}
