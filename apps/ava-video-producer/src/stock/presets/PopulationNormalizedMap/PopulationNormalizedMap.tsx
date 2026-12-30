import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { FractionKey } from "./FractionKey";
import { getMeasureFromFrame } from "./getMeasureFromFrame";
import { getPopulationRateFromCounts } from "./getPopulationRateFromCounts";
import { MAP_CUES } from "./mapCues";
import { MapHeadings } from "./MapHeadings";
import { PopulationLegend } from "./PopulationLegend";
import { ZoneLeaders } from "./ZoneLeaders";
import { ZoneMap } from "./ZoneMap";
import { ZoneRows } from "./ZoneRows";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./PopulationNormalizedMap.schema";
import type { ReactNode } from "react";
/** Inputs for PopulationNormalizedMap. */
type Props = GraphicProps & { input: Input };

/**
 * One map of zones as two pictures: colored by count, then by rate. Between
 * them only the outlines are left, so no color is read on the wrong scale.
 */
export function PopulationNormalizedMap({
  frame,
  accent,
  input,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const measure = getMeasureFromFrame({ frame, motion });
  const rows = {
    input,
    frame,
    hasCount: input.keepFractionsVisible || frame < MAP_CUES.fractionsGone,
  };
  return (
    <g>
      <MapHeadings input={input} />
      <ZoneMap {...{ input, frame, accent, measure }} />
      <ZoneLeaders input={input} />
      <ZoneRows {...rows} />
      <FractionKey {...rows} />
      <PopulationLegend {...{ input, accent, measure }} />
    </g>
  );
}
