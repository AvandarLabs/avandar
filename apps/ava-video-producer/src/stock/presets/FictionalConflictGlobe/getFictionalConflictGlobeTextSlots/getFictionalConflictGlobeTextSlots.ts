import {
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  CONFLICT_GLOBE_ITEM,
  getGlobeThemeMetrics,
  getGlobeTimelineFromTheme,
} from "../FictionalConflictGlobeTextGeometry";
import { clearGlobeTextSlots } from "./clearGlobeTextSlots";
import { getGlobeClearanceRelations } from "./getGlobeClearanceRelations";
import { getGlobeObstacleBoxes } from "./getGlobeObstacleBoxes";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../FictionalConflictGlobe.schema";

function _getCopySlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  return [
    getStockLabelSlot(
      theme,
      CONFLICT_GLOBE_ITEM,
      ["scenarioCaption"],
      input.scenarioCaption,
      50,
      45,
      850,
      16,
      2,
    ),
    getStockLabelSlot(
      theme,
      CONFLICT_GLOBE_ITEM,
      ["markerMeaning"],
      input.markerMeaning,
      50,
      550,
      720,
      16,
      2,
    ),
    {
      ...getStockLabelSlot(
        theme,
        CONFLICT_GLOBE_ITEM,
        ["incidents", "count"],
        `${input.incidents.length} ×`,
        890,
        550,
        100,
        24,
        1,
      ),
      anchor: "end",
      breakLongWords: false,
    },
  ];
}

function _getIncidentSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  if (!input.showLabels) {
    return [];
  }
  return input.incidents.flatMap((incident, index) => {
    const labelY = 145 + index * 100;
    const indexSlot: WrappedTextSlot = {
      ...getStockLabelSlot(
        theme,
        CONFLICT_GLOBE_ITEM,
        ["incidents", index, "index"],
        String(index + 1),
        616,
        labelY,
        25,
        12,
        1,
      ),
      breakLongWords: false,
    };
    const labelSlot = getStockLabelSlot(
      theme,
      CONFLICT_GLOBE_ITEM,
      ["incidents", index, "label"],
      incident.label,
      650,
      labelY,
      260,
      14,
      3,
    );
    return [indexSlot, labelSlot];
  });
}

/**
 * Declares scenario caption, marker legend, incident count, and optional
 * incident callout text slots for `fictional-conflict-globe`.
 */
export function getFictionalConflictGlobeTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const timeline = getGlobeTimelineFromTheme(input, theme);
  const metrics = getGlobeThemeMetrics(theme);
  const obstacles = getGlobeObstacleBoxes(timeline, metrics);
  const baseSlots = [
    ..._getCopySlots(input, theme),
    ..._getIncidentSlots(input, theme),
  ];
  const clearedByText = withStockTextClearance(
    baseSlots,
    getGlobeClearanceRelations(input),
  );
  return clearGlobeTextSlots(clearedByText, theme, obstacles);
}
