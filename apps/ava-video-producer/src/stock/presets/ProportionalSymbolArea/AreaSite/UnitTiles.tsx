import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { AREA_CUES } from "../areaCues.constants";
import type { AreaPaint } from "../useAreaPlan/useAreaPaint";
import type { ReactNode } from "react";

type Props = {
  /** Names each tile, for example `a:0` for the first one of site `a`. */
  owner: string;
  tiles: ReadonlyArray<{ x: number; y: number }>;
  side: number;
  paint: AreaPaint;
  frame: number;
  /** How far each unit has come into its circle. */
  progress: readonly number[];
};

/** The units of one site as equal squares. Each goes as its part fills. */
export function UnitTiles({
  owner,
  tiles,
  side,
  paint,
  frame,
  progress,
}: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  if (frame >= AREA_CUES.discs) {
    return null;
  }
  return tiles.map(({ x, y }, unit) => {
    return progress[unit] === 1 ? null : (
      <g
        key={`${owner}:${unit}`}
        data-unit-tile={`${owner}:${unit}`}
        opacity={1 - progress[unit]}
      >
        <SteadyRect
          {...{ x, y }}
          width={side}
          height={side}
          fill={paint.tile}
          stroke={paint.accent}
          strokeOpacity={atomic.opacity["70"]}
          strokeWidth={paint.outlineWidth}
        />
      </g>
    );
  });
}
