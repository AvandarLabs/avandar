import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { getStepCue } from "../../../primitives/CueFadeIn/getStepCue/getStepCue";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { AREA_CUES } from "../areaCues.constants";
import { AreaTag } from "../AreaTag";
import { AreaListRow } from "./AreaListRow";
import { UnitTiles } from "./UnitTiles";
import type { AreaPlan, AreaSitePlan } from "../useAreaPlan/useAreaPlan";
import type { ReactNode } from "react";

/** From one site to the next, before the theme spreads or gathers them. */
const SITE_STAGGER = 3;
/** The frames each site keeps to come in before all of them stand. */
const SITE_FRAMES = 18;

type Props = {
  plan: AreaPlan;
  sitePlan: AreaSitePlan;
  frame: number;
  /** How far each unit has come into its circle. */
  progress: readonly number[];
};

/** What a site brings along: its number, its row in the list and its tiles. */
export function SiteOpening({
  plan: { sites, paint, tagSize },
  sitePlan: { site, index, tag, hasTilesInList, ...place },
  frame,
  progress,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const cue = getStepCue({
    cue: AREA_CUES.sites,
    end: AREA_CUES.sitesStand,
    index,
    numSteps: sites.length,
    needed: SITE_FRAMES,
    stagger: motion.scaleStagger(SITE_STAGGER),
  });
  // A dot keeps the place of a site whose tiles stand in the list.
  const hasDot = hasTilesInList && frame < AREA_CUES.discs;
  return (
    <CueFadeIn frame={frame} cue={cue} last={cue + SITE_FRAMES} step="reveal">
      {hasDot ? (
        <circle
          data-site-place={site.id}
          cx={place.x}
          cy={place.y}
          r={paint.lineWidth}
          fill={paint.accent}
        />
      ) : undefined}
      <UnitTiles
        owner={site.id}
        tiles={place.tiles}
        side={place.side}
        {...{ paint, frame, progress }}
      />
      <AreaTag
        text={`#${index + 1}`}
        {...tag}
        fontSize={tagSize}
        color={paint.tag}
        fit={{ slotId: `sites.${index}.tag`, fieldPath: ["sites", index] }}
      />
      <AreaListRow {...{ site, index, hasTilesInList }} />
    </CueFadeIn>
  );
}
