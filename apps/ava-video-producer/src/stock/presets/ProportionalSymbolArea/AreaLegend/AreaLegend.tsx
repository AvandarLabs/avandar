import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { AREA_CUES } from "../areaCues.constants";
import { AREA_KEY } from "../areaPlaces.constants";
import { getUnitProgress } from "../AreaSite/getUnitProgress";
import { SiteSectors } from "../AreaSite/SiteSectors";
import { SymbolOutline } from "../AreaSite/SymbolOutline";
import { UnitTiles } from "../AreaSite/UnitTiles";
import { AreaComparison } from "./AreaComparison";
import { AreaKeyTexts } from "./AreaKeyTexts";
import type { Input } from "../ProportionalSymbolArea.schema";
import type { AreaPlan } from "../useAreaPlan/useAreaPlan";
import type { ReactNode } from "react";

/** The frames the key takes to come in at the most. */
const KEY_FRAMES = 18;
const OWNER = "key";

type Props = { input: Input; plan: AreaPlan; frame: number };

/**
 * The key for one unit, which turns from a tile into a disc of the same area
 * together with the units on the map, and the comparison of two sites.
 */
export function AreaLegend({ input, plan, frame }: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { areaPerUnit, unitLabel, showRadiusComparison } = input;
  const { paint } = plan;
  const { x, y } = AREA_KEY;
  const { sites: cue } = AREA_CUES;
  const side = Math.sqrt(areaPerUnit);
  const radius = Math.sqrt(areaPerUnit / Math.PI);
  const progress = [getUnitProgress({ frame, unit: 0, numUnits: 1, motion })];
  const tiles = [{ x: x - side / 2, y: y - side / 2 }];
  const circle = { owner: OWNER, x, y, radius, paint, frame };
  return (
    <g data-area-legend="true" data-area-per-unit={areaPerUnit}>
      <CueFadeIn {...{ frame, cue }} last={cue + KEY_FRAMES} step="reveal">
        <UnitTiles owner={OWNER} {...{ tiles, side, paint, frame, progress }} />
        <AreaKeyTexts {...{ areaPerUnit, unitLabel }} />
      </CueFadeIn>
      <SiteSectors {...{ ...circle, progress }} />
      <SymbolOutline {...circle} />
      {showRadiusComparison ? (
        <AreaComparison {...{ input, plan, frame }} />
      ) : undefined}
    </g>
  );
}
