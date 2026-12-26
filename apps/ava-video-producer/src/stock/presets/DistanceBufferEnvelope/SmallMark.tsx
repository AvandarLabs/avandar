import { getSteadySketchProfile } from "../../primitives/SteadyShape/getSteadySketchProfile/getSteadySketchProfile";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { SketchedShape } from "../../primitives/SketchedShape";
import type { ComponentProps, ReactNode } from "react";

type Props = Omit<
  ComponentProps<typeof SketchedShape>,
  "profile" | "strokeWidth"
> & { stroke: string };

/** The heaviest outline that leaves a number room inside a mark. */
const HEAVIEST = 1.75;
/** The share of the usual wobble that a mark this small has room for. */
const WOBBLE = 1 / 3;

/**
 * One of the small marks that may hold a number. Its outline follows the
 * theme, but only as heavy and as rough as the number leaves room for.
 */
export function SmallMark(props: Readonly<Props>): ReactNode {
  const { shape, stroke } = props;
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = Math.min(useCappedStroke("hairline"), HEAVIEST);
  const steady = getSteadySketchProfile({
    shape,
    profile: shape.kind === "rect" ? sketch.box : sketch.shape,
    paint: { stroke, strokeWidth, fill: "none" },
  });
  return (
    <SteadyShape
      {...props}
      profile={{ ...steady, roughness: steady.roughness * WOBBLE }}
      strokeWidth={strokeWidth}
    />
  );
}
