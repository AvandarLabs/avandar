import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  DOSE_COHORT_ITEM,
  getDoseThemeMetrics,
  getDoseTimelineFromTheme,
} from "../DoseCohortReturnPathsTextGeometry";
import { clearDoseTextSlots } from "./clearDoseTextSlots";
import { getDoseClearanceRelations } from "./getDoseClearanceRelations";
import { getDoseObstacleBoxes } from "./getDoseObstacleBoxes";
import {
  getDoseNativeTextRole,
  getDoseVisitSlots,
  type DoseBuildContext,
} from "./getDoseVisitSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../DoseCohortReturnPaths.schema";

const LEGEND_KEYS = ["recorded", "missed", "notDue", "unknown"] as const;

function _getBaselineCountSlot(context: DoseBuildContext): SingleLineTextSlot {
  const { input, theme } = context;
  const labelRole = getDoseNativeTextRole(theme.semantic.text.graphic.label);
  return {
    item: DOSE_COHORT_ITEM,
    slotId: "baselineCount",
    fieldPath: ["participants"],
    tokenPath: "text.graphic.label",
    text: String(input.participants.length),
    role: labelRole,
    fontSize: labelRole.fontSize,
    x: 415,
    y: 60,
    width: STOCK_TEXT_CANVAS.width - 415,
    policy: "single-line",
    classicValidation: { policy: "unbounded" },
    availableBounds: STOCK_TEXT_CANVAS,
  };
}

function _getTopSlots(context: DoseBuildContext): TextSlot[] {
  const { input, theme } = context;
  const sceneSlot = getStockLabelSlot(
    theme,
    DOSE_COHORT_ITEM,
    ["sceneLabel"],
    input.sceneLabel,
    32,
    30,
    700,
    12,
    3,
  );
  const baselineSlot = getStockLabelSlot(
    theme,
    DOSE_COHORT_ITEM,
    ["copy", "baseline"],
    input.copy.baseline,
    32,
    60,
    360,
    12,
    3,
  );
  return [sceneSlot, baselineSlot, _getBaselineCountSlot(context)];
}

function _getParticipantSlots(context: DoseBuildContext): WrappedTextSlot[] {
  const { input, theme } = context;
  return input.participants.map((participant, index) => {
    return getStockLabelSlot(
      theme,
      DOSE_COHORT_ITEM,
      ["participants", index, "label"],
      participant.label,
      32,
      180 + index * 40,
      215,
      12,
      2,
    );
  });
}

function _getLegendSlots(context: DoseBuildContext): WrappedTextSlot[] {
  const { input, theme } = context;
  const categorySlots = LEGEND_KEYS.map((key, index) => {
    return getStockLabelSlot(
      theme,
      DOSE_COHORT_ITEM,
      ["copy", key],
      input.copy[key],
      22 + index * 230,
      510,
      215,
      12,
      4,
    );
  });
  if (!input.showFractions) {
    return categorySlots;
  }
  return [
    ...categorySlots,
    getStockLabelSlot(
      theme,
      DOSE_COHORT_ITEM,
      ["copy", "retained"],
      input.copy.retained,
      32,
      585,
      880,
      12,
      1,
    ),
  ];
}

/**
 * Declares header, visit, participant, legend, and optional fraction/retained
 * text slots for `dose-cohort-return-paths`.
 */
export function getDoseCohortTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const timeline = getDoseTimelineFromTheme(input, theme);
  const metrics = getDoseThemeMetrics(theme);
  const context: DoseBuildContext = {
    input,
    theme,
    timeline,
    metrics,
    obstacles: getDoseObstacleBoxes(input, timeline, metrics),
  };
  const baseSlots = [
    ..._getTopSlots(context),
    ...getDoseVisitSlots(context),
    ..._getParticipantSlots(context),
    ..._getLegendSlots(context),
  ];
  const clearedByText = withStockTextClearance(
    baseSlots,
    getDoseClearanceRelations(input),
  );
  return clearDoseTextSlots(clearedByText, context);
}
