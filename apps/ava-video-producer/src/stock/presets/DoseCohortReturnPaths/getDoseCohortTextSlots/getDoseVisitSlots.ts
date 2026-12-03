import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
} from "../../../primitives/stockTextSlots";
import {
  DOSE_COHORT_ITEM,
  getDoseRecordedCount,
  type DoseFramePose,
  type DoseThemeMetrics,
} from "../DoseCohortReturnPathsTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../DoseCohortReturnPaths.schema";
import type { DoseObstacle } from "./getDoseObstacleBoxes";

/** Shared context for declaring Dose Cohort Return Paths text slots. */
export type DoseBuildContext = Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
  timeline: readonly DoseFramePose[];
  metrics: DoseThemeMetrics;
  obstacles: readonly DoseObstacle[];
}>;

/** Strips attributes that native Classic SVG `<text>` elements omit. */
export function getDoseNativeTextRole(
  role: ResolvedVideoTheme["semantic"]["text"]["graphic"]["label"],
): ResolvedVideoTheme["semantic"]["text"]["graphic"]["label"] {
  return {
    ...role,
    fontStyle: undefined,
    letterSpacing: undefined,
    textTransform: undefined,
    fontVariantNumeric: undefined,
    strokeWidth: undefined,
    alpha: 1,
  };
}

function _createVisitFractionSlot(
  context: DoseBuildContext,
  visitId: string,
  visitIndex: number,
  settledX: number,
): SingleLineTextSlot {
  const { input, theme } = context;
  const secondaryRole = getDoseNativeTextRole(
    theme.semantic.text.graphic.secondary,
  );
  return {
    item: DOSE_COHORT_ITEM,
    slotId: `visits.${visitIndex}.fraction`,
    fieldPath: ["visits", visitIndex, "fraction"],
    tokenPath: "text.graphic.secondary",
    text: `${getDoseRecordedCount(input, visitId)}/${input.participants.length}`,
    role: secondaryRole,
    fontSize: secondaryRole.fontSize,
    x: settledX,
    y: 150,
    width: 155,
    anchor: "middle",
    policy: "single-line",
    classicValidation: { policy: "unbounded" },
    availableBounds: STOCK_TEXT_CANVAS,
  };
}

/** Declares moving visit label and optional fraction slots across columns. */
export function getDoseVisitSlots(context: DoseBuildContext): TextSlot[] {
  const { input, theme } = context;
  return input.visits.flatMap((visit, index) => {
    const settledX = 380 + index * 155;
    const labelSlot: WrappedTextSlot = getStockLabelSlot(
      theme,
      DOSE_COHORT_ITEM,
      ["visits", index, "label"],
      visit.label,
      settledX - 75,
      100,
      140,
      12,
      3,
    );
    if (!input.showFractions) {
      return [labelSlot];
    }
    return [
      labelSlot,
      _createVisitFractionSlot(context, visit.id, index, settledX),
    ];
  });
}
