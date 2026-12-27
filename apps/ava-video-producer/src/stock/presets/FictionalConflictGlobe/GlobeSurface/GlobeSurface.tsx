import { GlobeProjection } from "../../../geography/GlobeProjection/GlobeProjection";
import { SketchedShape } from "../../../primitives/SketchedShape";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { GLOBE } from "../getGlobePlaces";
import { Graticule } from "./Graticule";
import type { ReactNode } from "react";

type Props = { longitude: number; showGraticule: boolean };
/** Pinned physical land and optional graticules share hemisphere clipping. */
export function GlobeSurface({
  longitude,
  showGraticule,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { x, y, radius } = GLOBE;
  const view = { centerLongitude: longitude, centerLatitude: 0, radius };
  // The geography stays quieter than the marks on it.
  const line = {
    stroke: tokens.color.inactive,
    strokeWidth: Math.min(scales.stroke(tokens.stroke.hairline), 1.5),
  };
  return (
    <g
      data-globe="world"
      data-longitude={longitude}
      transform={`translate(${x} ${y})`}
    >
      <SteadyShape
        {...line}
        shape={{ kind: "circle", cx: 0, cy: 0, r: radius }}
        profile={tokens.sketch.shape}
        fill={tokens.color.surface}
      />
      {showGraticule ? <Graticule view={view} /> : undefined}
      <SketchedShape
        {...line}
        shape={{
          kind: "path",
          d: GlobeProjection.getLandPathFromView(view) ?? "",
        }}
        profile={tokens.sketch.shape}
        data-geography="natural-earth-land"
        fill={tokens.color.elevated}
      />
    </g>
  );
}
