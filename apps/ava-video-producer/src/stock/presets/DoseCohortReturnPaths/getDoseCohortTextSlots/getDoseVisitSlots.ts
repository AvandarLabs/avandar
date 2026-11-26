import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  getStockTextPaint,
} from "../../../primitives/stockTextSlots";
import {
  DOSE_COHORT_ITEM,
  createDoseNeighbor,
  getDoseRecordedCount,
  getDoseSlotDiagnostic,
  type DoseFramePose,
  type DoseThemeMetrics,
} from "../DoseCohortReturnPathsTextGeometry";
import { getDoseVisitColumnObstacles } from "./getDoseObstacleBoxes";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../DoseCohortReturnPaths.schema";

/** Shared context for declaring Dose Cohort Return Paths text slots. */
export type DoseBuildContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  timeline: readonly DoseFramePose[];
  metrics: DoseThemeMetrics;
  obstacles: readonly StockObstacleBox[];
};

function _getSlotBands(
  slot: TextSlot,
): ReturnType<typeof getStockSlotLineBounds> {
  if (slot.policy !== "single-line") {
    return getStockSlotLineBounds(slot);
  }
  const paint = getStockTextPaint(slot);
  return paint ? [paint] : [];
}

function _clearVisitColumnSlot<TSlot extends TextSlot>(
  slot: TSlot,
  context: Readonly<DoseBuildContext>,
  visitIndex: number,
): TSlot {
  const shifts = context.timeline.map((pose) => {
    return pose.visitShifts[visitIndex];
  });
  const columnObstacles = getDoseVisitColumnObstacles(
    context.input,
    context.timeline,
    context.metrics,
    visitIndex,
  );
  return {
    ...slot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: _getSlotBands(slot),
      initial: {
        left: STOCK_TEXT_CANVAS.x - Math.min(...shifts),
        top: STOCK_TEXT_CANVAS.y,
        right: STOCK_TEXT_CANVAS.width - Math.max(...shifts),
        bottom: STOCK_TEXT_CANVAS.height,
      },
      obstacles: columnObstacles,
    }),
  };
}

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

/** Tightens a static Dose Cohort slot against full-canvas static obstacles. */
export function getDoseClearedStaticSlot<TSlot extends TextSlot>(
  slot: TSlot,
  obstacles: readonly StockObstacleBox[],
): TSlot {
  return {
    ...slot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: _getSlotBands(slot),
      initial: {
        left: STOCK_TEXT_CANVAS.x,
        top: STOCK_TEXT_CANVAS.y,
        right: STOCK_TEXT_CANVAS.width,
        bottom: STOCK_TEXT_CANVAS.height,
      },
      obstacles,
    }),
  };
}

/** Declares moving visit label and optional fraction slots across columns. */
export function getDoseVisitSlots(
  context: Readonly<DoseBuildContext>,
): TextSlot[] {
  const { input, theme } = context;
  const secondaryRole = getDoseNativeTextRole(
    theme.semantic.text.graphic.secondary,
  );
  const diagnostic = getDoseSlotDiagnostic({
    theme,
    shapeNeighbor: createDoseNeighbor("visits.arches", "sketch.shape"),
    motionNeighbor: createDoseNeighbor(
      "visits.columns",
      "motion.travel.easing",
    ),
  });
  return input.visits.flatMap((visit, index) => {
    const settledX = 380 + index * 155;
    const labelSlot: WrappedTextSlot = _clearVisitColumnSlot(
      {
        ...getStockLabelSlot(
          theme,
          DOSE_COHORT_ITEM,
          ["visits", index, "label"],
          visit.label,
          settledX - 75,
          100,
          140,
          12,
          3,
        ),
        ...diagnostic,
      },
      context,
      index,
    );
    if (!input.showFractions) {
      return [labelSlot];
    }
    const fractionSlot: SingleLineTextSlot = _clearVisitColumnSlot(
      {
        item: DOSE_COHORT_ITEM,
        slotId: `visits.${index}.fraction`,
        fieldPath: ["visits", index, "fraction"],
        tokenPath: "text.graphic.secondary",
        text: `${getDoseRecordedCount(input, visit.id)}/${input.participants.length}`,
        role: secondaryRole,
        fontSize: secondaryRole.fontSize,
        x: settledX,
        y: 150,
        width: 155,
        anchor: "middle",
        policy: "single-line",
        classicValidation: { policy: "unbounded" },
        ...diagnostic,
      },
      context,
      index,
    );
    return [labelSlot, fractionSlot];
  });
}
