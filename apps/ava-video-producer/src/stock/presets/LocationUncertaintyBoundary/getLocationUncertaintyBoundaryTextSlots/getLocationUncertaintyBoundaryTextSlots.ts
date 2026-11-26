import {
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import { getAssignmentsFromLocations } from "../getAssignmentsFromLocations";
import {
  LOCATION_BOUNDARY_ITEM,
  getLocationThemeMetrics,
  getLocationTimelineFromTheme,
} from "../LocationUncertaintyBoundaryTextGeometry";
import { clearLocationTextSlots } from "./clearLocationTextSlots";
import { getLocationClearanceRelations } from "./getLocationClearanceRelations";
import {
  getLocationDistrictSlots,
  type LocationBuildContext,
} from "./getLocationDistrictSlots";
import { getLocationRowSlots } from "./getLocationRowSlots";
import {
  getLocationSummarySpecs,
  type LocationSummarySpec,
} from "./getLocationSummarySpecs";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../LocationUncertaintyBoundary.schema";

function _createSummarySlot(
  theme: ResolvedVideoTheme,
  spec: Readonly<LocationSummarySpec>,
): WrappedTextSlot {
  return getStockLabelSlot(
    theme,
    LOCATION_BOUNDARY_ITEM,
    spec.fieldPath,
    spec.text,
    spec.x,
    spec.y,
    spec.width,
    spec.fontSize,
    spec.maxLines,
  );
}

function _createContext(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): { context: LocationBuildContext; definiteCount: number } {
  const assignments = getAssignmentsFromLocations(input);
  const focusedIndex = Math.max(
    0,
    assignments.findIndex((location) => {
      return location.id === input.focusedLocationId;
    }),
  );
  const definiteCount = assignments.filter((location) => {
    return location.district >= 0;
  }).length;
  return {
    definiteCount,
    context: {
      input,
      theme,
      assignments,
      possibleDistricts: new Set(assignments[focusedIndex]?.possible ?? []),
      focusedIndex,
      metrics: getLocationThemeMetrics(theme),
      timeline: getLocationTimelineFromTheme(theme),
    },
  };
}

/**
 * Declares every header, summary, moving district, pin, and assignment-row
 * text slot for `location-uncertainty-boundary`.
 */
export function getLocationUncertaintyBoundaryTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const { context, definiteCount } = _createContext(input, theme);
  const summarySlots = getLocationSummarySpecs(input, definiteCount).map(
    (spec) => {
      return _createSummarySlot(theme, spec);
    },
  );
  const baseSlots = [
    ...summarySlots,
    ...getLocationDistrictSlots(context),
    ...getLocationRowSlots(context),
  ];
  const clearedTextSlots = withStockTextClearance(
    baseSlots,
    getLocationClearanceRelations(baseSlots),
  );
  return clearLocationTextSlots(clearedTextSlots, context);
}
