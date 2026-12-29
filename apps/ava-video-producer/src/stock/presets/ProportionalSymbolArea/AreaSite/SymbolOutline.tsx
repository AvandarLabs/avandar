import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { AREA_CUES } from "../areaCues.constants";
import type { AreaPaint } from "../useAreaPlan/useAreaPaint";
import type { ReactNode } from "react";

type Props = {
  owner: string;
  x: number;
  y: number;
  radius: number;
  paint: AreaPaint;
  frame: number;
};

/** The outline of a circle, on the map before its first unit moves in. */
export function SymbolOutline({
  owner,
  x,
  y,
  radius,
  paint,
  frame,
}: Readonly<Props>): ReactNode {
  const { shape } = GraphicThemeHooks.useGraphicTokens().sketch;
  const { outlines, firstUnit } = AREA_CUES;
  return (
    <CueFadeIn
      frame={frame}
      cue={outlines}
      last={firstUnit}
      step="press"
      data-outline={owner}
      data-rough-shape={shape.roughness > 0 ? shape.roughness : undefined}
    >
      <SteadyShape
        shape={{ kind: "circle", cx: x, cy: y, r: radius }}
        profile={shape}
        stroke={paint.accent}
        strokeWidth={paint.outlineWidth}
      />
    </CueFadeIn>
  );
}
