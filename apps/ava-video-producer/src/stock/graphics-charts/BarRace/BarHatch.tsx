import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PLOT, WIDEST_HATCH } from "./BarRace.constants";
import type { ReactNode } from "react";

type Props = {
  id: string;
  /** The bar's position in the list, which picks the pattern. */
  barIndex: number;
  /** The top of the bar, so the pattern travels with it. */
  y: number;
};

/** Side of the square the pattern repeats in. */
const TILE = 10;
/** One pattern per place in the list, legible in a stripe of a few units. */
const HATCHES = [
  "M-2 2 L2 -2 M0 10 L10 0 M8 12 L12 8",
  "M5 0 V10",
  "M8 -2 L12 2 M0 0 L10 10 M-2 8 L2 12",
  "M0 5 H10",
] as const;

/** Declares the hatch that tells one bar's stripes from another's. */
export function BarHatch({ id, barIndex, y }: Readonly<Props>): ReactNode {
  const { color, stroke, alpha, sketch } = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <pattern
      id={id}
      width={TILE}
      height={TILE}
      patternUnits="userSpaceOnUse"
      patternTransform={`translate(${PLOT.left} ${y})`}
    >
      <SketchedShape
        shape={{ kind: "path", d: HATCHES[barIndex % HATCHES.length] }}
        profile={{ ...sketch.shape, roughness: 0 }}
        stroke={color.ground}
        strokeWidth={Math.min(shapes.stroke(stroke.outline), WIDEST_HATCH)}
        strokeOpacity={alpha.dimmed}
      />
    </pattern>
  );
}
