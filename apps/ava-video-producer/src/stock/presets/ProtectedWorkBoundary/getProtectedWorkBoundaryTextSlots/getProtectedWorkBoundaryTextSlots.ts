import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  withStockTextClearance,
  type StockTextNeighbors,
} from "../../../primitives/stockTextSlots";
import {
  BOUNDARY_ITEM,
  BOUNDARY_SLOT_BOTTOM,
  BOUNDARY_SLOT_TOP,
  BOUNDARY_UNIT_HALF_STROKE,
  createBoundaryNeighbor,
  getBoundarySlotDiagnostic,
  getBoundaryThemeMetrics,
  getBoundaryTimelineFromTheme,
  type BoundaryFramePose,
  type BoundaryThemeMetrics,
} from "../ProtectedWorkBoundaryTextGeometry";
import {
  getBoundaryObstacleClearedBounds,
  getBoundaryWorkerFigureBoxes,
} from "./getBoundaryObstacleBounds";
import {
  getBoundaryRequestSlot,
  getBoundaryScheduleSlots,
} from "./getBoundaryScheduleSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ProtectedWorkBoundary.schema";

type SlotsOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
};

type FixedLabelContext = {
  input: Readonly<Input>;
  theme: ResolvedVideoTheme;
  timeline: readonly BoundaryFramePose[];
  metrics: Readonly<BoundaryThemeMetrics>;
};

const DEFER_TRAY_BOX = {
  xMin: 650 - BOUNDARY_UNIT_HALF_STROKE,
  xMax: 910 + BOUNDARY_UNIT_HALF_STROKE,
  yMin: 75 - BOUNDARY_UNIT_HALF_STROKE,
  yMax: 200 + BOUNDARY_UNIT_HALF_STROKE,
} as const;

const FOOTER_SPECS = [
  { field: "unit" as const, x: 45, width: 400 },
  { field: "example" as const, x: 500, width: 410 },
] as const;

function _getFooterDiagnostic(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): ReturnType<typeof getBoundarySlotDiagnostic> {
  const isReschedule = input.request.placement === "reschedule";
  return getBoundarySlotDiagnostic({
    theme,
    boxNeighbor: createBoundaryNeighbor("slots.strip", "sketch.box"),
    shapeNeighbor: isReschedule
      ? createBoundaryNeighbor("request.link", "sketch.shape")
      : undefined,
    motionNeighbor: isReschedule
      ? createBoundaryNeighbor("request.link", "motion.travel.easing")
      : undefined,
  });
}

function _createFooterSlots(
  context: Readonly<FixedLabelContext>,
): WrappedTextSlot[] {
  const { input, theme, timeline, metrics } = context;
  const diagnostic = _getFooterDiagnostic(input, theme);
  return FOOTER_SPECS.map((spec) => {
    const baseSlot = getStockLabelSlot(
      theme,
      BOUNDARY_ITEM,
      ["labels", spec.field],
      input.labels[spec.field],
      spec.x,
      550,
      spec.width,
      14,
      3,
    );
    return {
      ...baseSlot,
      availableBounds: getBoundaryObstacleClearedBounds({
        slot: baseSlot,
        initial: {
          left: 0,
          top: BOUNDARY_SLOT_BOTTOM + BOUNDARY_UNIT_HALF_STROKE,
          right: STOCK_TEXT_CANVAS.width,
          bottom: STOCK_TEXT_CANVAS.height,
        },
        staticObstacles: [],
        timeline,
        input,
        metrics,
        requiresSlotsVisible: false,
        requiresDispositionVisible: false,
      }),
      ...diagnostic,
    };
  });
}

function _withTopAreaObstacles(
  baseSlot: WrappedTextSlot,
  context: Readonly<FixedLabelContext>,
): WrappedTextSlot {
  const { input, theme, timeline, metrics } = context;
  const workerObstacles = getBoundaryWorkerFigureBoxes(metrics);
  const deferObstacles =
    input.request.placement === "defer" ? [DEFER_TRAY_BOX] : [];
  return {
    ...baseSlot,
    availableBounds: getBoundaryObstacleClearedBounds({
      slot: baseSlot,
      initial: {
        left: 0,
        top: 0,
        right: STOCK_TEXT_CANVAS.width,
        bottom: BOUNDARY_SLOT_TOP - BOUNDARY_UNIT_HALF_STROKE,
      },
      staticObstacles: [...workerObstacles, ...deferObstacles],
      timeline,
      input,
      metrics,
      requiresSlotsVisible: false,
      requiresDispositionVisible: false,
    }),
    ...getBoundarySlotDiagnostic({
      theme,
      boxNeighbor: createBoundaryNeighbor("request.card", "sketch.box"),
      shapeNeighbor: createBoundaryNeighbor("worker.figure", "sketch.shape"),
      motionNeighbor: createBoundaryNeighbor(
        "request.travel",
        "motion.travel.easing",
      ),
    }),
  };
}

function _createTopAndWorkerSlots(
  context: Readonly<FixedLabelContext>,
): WrappedTextSlot[] {
  const { input, theme } = context;
  const protectedBase = getStockLabelSlot(
    theme,
    BOUNDARY_ITEM,
    ["labels", "protected"],
    input.labels.protected,
    45,
    195,
    500,
    12,
    2,
  );
  const workerBase = getStockLabelSlot(
    theme,
    BOUNDARY_ITEM,
    ["workerLabel"],
    input.workerLabel,
    130,
    40,
    250,
    12,
    3,
  );
  return [
    _withTopAreaObstacles(protectedBase, context),
    _withTopAreaObstacles(workerBase, context),
  ];
}

function _getDispositionInitialEdges(isDefer: boolean): {
  left: number;
  top: number;
  right: number;
  bottom: number;
} {
  return isDefer
    ? {
        left: 0,
        top: 0,
        right: STOCK_TEXT_CANVAS.width,
        bottom: 75 - BOUNDARY_UNIT_HALF_STROKE,
      }
    : {
        left: 0,
        top: BOUNDARY_SLOT_BOTTOM + BOUNDARY_UNIT_HALF_STROKE,
        right: STOCK_TEXT_CANVAS.width,
        bottom: STOCK_TEXT_CANVAS.height,
      };
}

function _createDispositionSlot(
  context: Readonly<FixedLabelContext>,
): WrappedTextSlot {
  const { input, theme, timeline, metrics } = context;
  const isDefer = input.request.placement === "defer";
  const baseSlot = getStockLabelSlot(
    theme,
    BOUNDARY_ITEM,
    ["labels", isDefer ? "deferred" : "rescheduled"],
    isDefer ? input.labels.deferred : input.labels.rescheduled,
    isDefer ? 650 : 50,
    isDefer ? 40 : 533,
    isDefer ? 260 : 860,
    12,
    3,
  );
  return {
    ...baseSlot,
    availableBounds: getBoundaryObstacleClearedBounds({
      slot: baseSlot,
      initial: _getDispositionInitialEdges(isDefer),
      staticObstacles: isDefer ? [DEFER_TRAY_BOX] : [],
      timeline,
      input,
      metrics,
      requiresSlotsVisible: false,
      requiresDispositionVisible: true,
    }),
    ...getBoundarySlotDiagnostic({
      theme,
      boxNeighbor: createBoundaryNeighbor("disposition.tray", "sketch.box"),
      shapeNeighbor: isDefer
        ? undefined
        : createBoundaryNeighbor("disposition.link", "sketch.shape"),
      motionNeighbor: createBoundaryNeighbor(
        "disposition.reveal",
        "motion.travel.easing",
      ),
    }),
  };
}

function _buildSlotColumnRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  return input.slots.flatMap((slot, index) => {
    const columnIds = [
      ...(input.showSlotLabels ? [`slots.${index}.label`] : []),
      `slots.${index}.kind`,
      ...(slot.workLabel !== null ? [`slots.${index}.workLabel`] : []),
    ];
    return columnIds.map((slotId, order) => {
      return {
        slotId,
        above: columnIds.slice(0, order),
        below: columnIds.slice(order + 1),
      };
    });
  });
}

function _buildGlobalRelations(input: Readonly<Input>): StockTextNeighbors[] {
  const isDefer = input.request.placement === "defer";
  return [
    {
      slotId: "labels.unit",
      right: ["labels.example"],
      ...(isDefer ? {} : { above: ["labels.rescheduled"] }),
    },
    {
      slotId: "labels.example",
      left: ["labels.unit"],
      ...(isDefer ? {} : { above: ["labels.rescheduled"] }),
    },
    {
      slotId: "workerLabel",
      below: ["labels.protected"],
      ...(isDefer ? { right: ["labels.deferred"] } : {}),
    },
    {
      slotId: "labels.protected",
      above: ["workerLabel"],
    },
    isDefer
      ? {
          slotId: "labels.deferred",
          left: ["workerLabel"],
        }
      : {
          slotId: "labels.rescheduled",
          below: ["labels.unit", "labels.example"],
        },
    ..._buildSlotColumnRelations(input),
  ];
}

/**
 * Declares every painted text slot for `protected-work-boundary` in authored
 * viewBox coordinates, shared by Node preflight and SVG rendering.
 */
export function getProtectedWorkBoundaryTextSlots({
  input,
  theme,
}: Readonly<SlotsOptions>): TextSlot[] {
  const metrics = getBoundaryThemeMetrics(theme);
  const timeline = getBoundaryTimelineFromTheme(input, theme);
  const context: FixedLabelContext = { input, theme, timeline, metrics };
  const declared: TextSlot[] = [
    ..._createFooterSlots(context),
    ..._createTopAndWorkerSlots(context),
    ...getBoundaryScheduleSlots(context),
    _createDispositionSlot(context),
    getBoundaryRequestSlot(context),
  ];
  return [...withStockTextClearance(declared, _buildGlobalRelations(input))];
}
