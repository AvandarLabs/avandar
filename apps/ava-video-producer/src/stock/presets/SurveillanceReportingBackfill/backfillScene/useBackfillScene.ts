import { useMemo } from "react";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { COUNT } from "../backfillPlaces.constants";
import { getFigureSize } from "../getFigureSize";
import { getLateReportsFromReports } from "./getLateReportsFromReports";
import { getReportsFromInput } from "./getReportsFromInput";
import { getUnitPlaceFromReports } from "./getUnitPlaceFromReports";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { Input } from "../SurveillanceReportingBackfill.schema";
import type { LateReport } from "./getLateReportsFromReports";
import type { Report } from "./getReportsFromInput";
import type { UnitPlace } from "./getUnitPlaceFromReports";

/** What stays the same on every frame: all places, ways and landings. */
export type BackfillScene = {
  reports: Report[];
  /** The late ones again, in the order in which they arrive. */
  late: LateReport[];
  unit: UnitPlace;
  countSize: FitTextSize;
};

/**
 * Lays an input out under the current theme. The columns, their numbers, the
 * tray, the chips and the list all read this one scene, so they always tell
 * the same state.
 */
export function useBackfillScene(input: Input): BackfillScene {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const motion = GraphicThemeHooks.useGraphicMotion();
  const unitSize = GraphicThemeHooks.useGraphicFontSize("3xs");
  const themeCountSize = GraphicThemeHooks.useGraphicFontSize("md");
  return useMemo(() => {
    const reports = getReportsFromInput(input);
    const numDays = input.eventBins.length;
    const countSize = getFigureSize({
      role,
      themeSize: themeCountSize,
      text: String(input.records.length),
      width: COUNT.width,
    });
    const unit = getUnitPlaceFromReports({
      ...{ reports, numDays, role, countSize },
      unit: input.copy.unit,
      themeSize: unitSize,
    });
    const late = getLateReportsFromReports({
      ...{ reports, numDays, motion },
      words: [unit.box],
    });
    return { reports, late, unit, countSize };
  }, [input, role, motion, unitSize, themeCountSize]);
}
