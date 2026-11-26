import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  DOSE_COHORT_ITEM,
  createDoseNeighbor,
  getDoseSlotDiagnostic,
  getDoseThemeMetrics,
  getDoseTimelineFromTheme,
} from "../DoseCohortReturnPathsTextGeometry";
import { getDoseClearanceRelations } from "./getDoseClearanceRelations";
import { getDoseObstacleBoxes } from "./getDoseObstacleBoxes";
import {
  getDoseClearedStaticSlot,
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

function _getBaselineCountSlot(
  context: Readonly<DoseBuildContext>,
): SingleLineTextSlot {
  const { input, theme, obstacles } = context;
  const labelRole = getDoseNativeTextRole(theme.semantic.text.graphic.label);
  return getDoseClearedStaticSlot(
    {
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
      ...getDoseSlotDiagnostic({
        theme,
        motionNeighbor: createDoseNeighbor(
          "visits.columns",
          "motion.travel.easing",
        ),
      }),
    },
    obstacles,
  );
}

function _getTopSlots(context: Readonly<DoseBuildContext>): TextSlot[] {
  const { input, theme, obstacles } = context;
  const sceneSlot = getDoseClearedStaticSlot(
    getStockLabelSlot(
      theme,
      DOSE_COHORT_ITEM,
      ["sceneLabel"],
      input.sceneLabel,
      32,
      30,
      700,
      12,
      3,
    ),
    obstacles,
  );
  const baselineSlot = getDoseClearedStaticSlot(
    {
      ...getStockLabelSlot(
        theme,
        DOSE_COHORT_ITEM,
        ["copy", "baseline"],
        input.copy.baseline,
        32,
        60,
        360,
        12,
        3,
      ),
      ...getDoseSlotDiagnostic({
        theme,
        motionNeighbor: createDoseNeighbor(
          "visits.columns",
          "motion.travel.easing",
        ),
      }),
    },
    obstacles,
  );
  return [sceneSlot, baselineSlot, _getBaselineCountSlot(context)];
}

function _getParticipantSlots(
  context: Readonly<DoseBuildContext>,
): WrappedTextSlot[] {
  const { input, theme, obstacles } = context;
  const diagnostic = getDoseSlotDiagnostic({
    theme,
    shapeNeighbor: createDoseNeighbor("cohort.tracks", "sketch.shape"),
    motionNeighbor: createDoseNeighbor("cohort.people", "motion.travel.easing"),
  });
  return input.participants.map((participant, index) => {
    return getDoseClearedStaticSlot(
      {
        ...getStockLabelSlot(
          theme,
          DOSE_COHORT_ITEM,
          ["participants", index, "label"],
          participant.label,
          32,
          180 + index * 40,
          215,
          12,
          2,
        ),
        ...diagnostic,
      },
      obstacles,
    );
  });
}

function _getLegendSlots(
  context: Readonly<DoseBuildContext>,
): WrappedTextSlot[] {
  const { input, theme, obstacles } = context;
  const diagnostic = getDoseSlotDiagnostic({
    theme,
    shapeNeighbor: createDoseNeighbor("legend.marks", "sketch.shape"),
  });
  const categorySlots = LEGEND_KEYS.map((key, index) => {
    return getDoseClearedStaticSlot(
      {
        ...getStockLabelSlot(
          theme,
          DOSE_COHORT_ITEM,
          ["copy", key],
          input.copy[key],
          22 + index * 230,
          510,
          215,
          12,
          4,
        ),
        ...diagnostic,
      },
      obstacles,
    );
  });
  if (!input.showFractions) {
    return categorySlots;
  }
  return [
    ...categorySlots,
    getDoseClearedStaticSlot(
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
      obstacles,
    ),
  ];
}

function _clampClearedSlot(slot: TextSlot): TextSlot {
  return slot.availableBounds
    ? {
        ...slot,
        availableBounds: getIntersectedStockBounds(
          slot.availableBounds,
          slot.availableBounds,
        ),
      }
    : slot;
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
  const slots = [
    ..._getTopSlots(context),
    ...getDoseVisitSlots(context),
    ..._getParticipantSlots(context),
    ..._getLegendSlots(context),
  ];
  return withStockTextClearance(slots, getDoseClearanceRelations(input)).map(
    _clampClearedSlot,
  );
}
