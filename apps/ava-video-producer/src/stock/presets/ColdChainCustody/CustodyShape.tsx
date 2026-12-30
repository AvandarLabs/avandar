import { getSteadySketchProfile } from "../../primitives/SteadyShape/getSteadySketchProfile/getSteadySketchProfile";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ComponentProps, ReactNode } from "react";

type Props = Omit<ComponentProps<typeof SteadyShape>, "profile"> & {
  strokeWidth: number;
  /** How round a box is. Hand-drawn ones have no round corners. */
  corner?: number;
};

/** The share of a steady line's wobble that a row has room for. */
const WOBBLE = 1 / 5;

/**
 * A line, a mark or a box in a row of `ColdChainCustody`. Rows leave only a
 * few units between their parts, so a hand-drawn line stays within a third of
 * a unit of its place, a fifth of what `SteadyShape` allows.
 */
export function CustodyShape({
  corner,
  ...outline
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const { shape, stroke, strokeWidth } = outline;
  const profile = shape.kind === "rect" ? sketch.box : sketch.shape;
  if (shape.kind === "rect" && profile.roughness === 0) {
    const { kind: _kind, ...box } = shape;
    const { shape: _shape, ...paint } = outline;
    return <StockRect {...box} rx={corner} {...paint} />;
  }
  const steady = getSteadySketchProfile({
    shape,
    profile,
    paint: { stroke, strokeWidth, fill: "none" },
  });
  return (
    <SteadyShape
      {...outline}
      profile={{ ...steady, roughness: steady.roughness * WOBBLE }}
    />
  );
}
