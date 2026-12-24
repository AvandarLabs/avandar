import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getUnitProgress } from "./getUnitProgress";
import { SiteOpening } from "./SiteOpening";
import { SiteSectors } from "./SiteSectors";
import { SiteValue } from "./SiteValue";
import { SymbolOutline } from "./SymbolOutline";
import type { AreaPlan, AreaSitePlan } from "../useAreaPlan/useAreaPlan";
import type { ReactNode } from "react";

type Props = { plan: AreaPlan; sitePlan: AreaSitePlan; frame: number };

/**
 * One site: its units as equal tiles, then the same units as equal parts of
 * its circle, then one disc with its value. The middle never moves.
 */
export function AreaSite({
  plan,
  sitePlan,
  frame,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { site, x, y, radius, side } = sitePlan;
  const numUnits = Math.max(
    ...plan.sites.map((other) => {
      return other.site.value;
    }),
  );
  const progress = sitePlan.tiles.map((_, unit) => {
    return getUnitProgress({ frame, unit, numUnits, motion });
  });
  const circle = { owner: site.id, x, y, radius, paint: plan.paint, frame };
  const disc = { "data-symbol": site.id, "data-area": site.value * side ** 2 };
  return (
    <g>
      <SiteOpening {...{ plan, sitePlan, frame, progress }} />
      <SiteSectors {...{ ...circle, progress, disc }} />
      <SymbolOutline {...circle} />
      <SiteValue {...{ plan, sitePlan, frame }} />
    </g>
  );
}
