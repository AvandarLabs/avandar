import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  getStockTextPaint,
} from "../../../primitives/stockTextSlots";
import {
  CARBON_CANVAS_EDGES,
  CARBON_STORAGE_ITEM,
  createCarbonNeighbor,
  getCarbonNativeSecondaryRole,
  getCarbonSlotDiagnostic,
} from "../CarbonStorageAccountingTextGeometry";
import {
  getCarbonAccountingObstacles,
  getCarbonReleasedRibbonObstacles,
} from "./getCarbonObstacles";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../CarbonStorageAccounting.schema";
import type { CarbonBuildContext } from "./getCarbonPhysicalSlots";

function _createLabel(
  theme: ResolvedVideoTheme,
  path: ReadonlyArray<string | number>,
  text: string,
  geometry: readonly [number, number, number, 12 | 14, number],
): WrappedTextSlot {
  const [x, y, width, fontSize, maxLines] = geometry;
  return getStockLabelSlot(
    theme,
    CARBON_STORAGE_ITEM,
    path,
    text,
    x,
    y,
    width,
    fontSize,
    maxLines,
  );
}

function _clearWrappedAccountingSlot(
  context: Readonly<CarbonBuildContext>,
  baseSlot: WrappedTextSlot,
  obstacles: readonly StockObstacleBox[],
  includeMotion: boolean,
): WrappedTextSlot {
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(baseSlot),
      initial: CARBON_CANVAS_EDGES,
      obstacles,
    }),
    ...getCarbonSlotDiagnostic({
      theme: context.theme,
      shapeNeighbor: createCarbonNeighbor(
        "accounting.brackets",
        "sketch.shape",
      ),
      motionNeighbor: includeMotion
        ? createCarbonNeighbor("accounting.ribbons", "motion.travel.easing")
        : undefined,
    }),
  };
}

function _createOperatorMarkSlot(
  context: Readonly<CarbonBuildContext>,
  slotId: string,
  text: string,
  x: number,
  obstacles: readonly StockObstacleBox[],
  includeMotion: boolean,
): SingleLineTextSlot {
  const role = getCarbonNativeSecondaryRole(context.theme);
  const baseSlot: SingleLineTextSlot = {
    item: CARBON_STORAGE_ITEM,
    slotId,
    fieldPath: [],
    tokenPath: "text.graphic.secondary",
    text,
    role,
    fontSize: role.fontSize,
    x,
    y: 515,
    width: 17,
    policy: "single-line",
    classicValidation: { policy: "unbounded" },
    availableBounds: STOCK_TEXT_CANVAS,
  };
  const paint = getStockTextPaint(baseSlot);
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: paint ? [paint] : [],
      initial: CARBON_CANVAS_EDGES,
      obstacles,
    }),
    ...getCarbonSlotDiagnostic({
      theme: context.theme,
      shapeNeighbor: createCarbonNeighbor("net.bracket", "sketch.shape"),
      motionNeighbor: includeMotion
        ? createCarbonNeighbor("accounting.ribbons", "motion.travel.easing")
        : undefined,
    }),
  };
}

function _createOneEmissionRowSlots(
  context: Readonly<CarbonBuildContext>,
  row: Readonly<Input["operatingEmissions"][number]>,
  index: number,
  obstacles: readonly StockObstacleBox[],
): WrappedTextSlot[] {
  const { input, theme } = context;
  const baseY = 204 + index * 80;
  const slots: WrappedTextSlot[] = [
    _createLabel(theme, ["operatingEmissions", index, "label"], row.label, [
      540,
      baseY,
      170,
      12,
      3,
    ]),
    _createLabel(
      theme,
      ["operatingEmissions", index, "tonnesCO2e"],
      String(row.tonnesCO2e),
      [730, baseY, 180, 12, 3],
    ),
    {
      ..._createLabel(
        theme,
        ["operatingEmissions", index, "unit"],
        input.copy.accountingUnit,
        [730, 248 + index * 80, 180, 12, 1],
      ),
      fieldPath: ["copy", "accountingUnit"],
    },
  ];
  return slots.map((slot) => {
    return _clearWrappedAccountingSlot(context, slot, obstacles, true);
  });
}

function _createNetQuantitySlots(
  context: Readonly<CarbonBuildContext>,
  obstacles: readonly StockObstacleBox[],
  includeMotion: boolean,
): WrappedTextSlot[] {
  const { input, theme } = context;
  const retained =
    input.capture.capturedTonnesCO2 - input.capture.releasedTonnesCO2;
  const emissions = input.operatingEmissions.reduce((sum, row) => {
    return sum + row.tonnesCO2e;
  }, 0);
  const specs = [
    {
      slotId: "net.retained",
      fieldPath: ["capture", "capturedTonnesCO2"],
      value: retained,
      index: 0,
    },
    {
      slotId: "net.emissions",
      fieldPath: ["operatingEmissions"],
      value: emissions,
      index: 1,
    },
    {
      slotId: "net.result",
      fieldPath: ["capture", "capturedTonnesCO2"],
      value: retained - emissions,
      index: 2,
    },
  ] as const;
  return specs.map(({ slotId, fieldPath, value, index }) => {
    const slot: WrappedTextSlot = {
      ..._createLabel(theme, fieldPath, String(value), [
        540 + index * 135,
        510,
        110,
        12,
        3,
      ]),
      slotId,
    };
    return _clearWrappedAccountingSlot(context, slot, obstacles, includeMotion);
  });
}

function _createNetCaptionPair(
  context: Readonly<CarbonBuildContext>,
  obstacles: readonly StockObstacleBox[],
  hasRibbon: boolean,
): readonly [WrappedTextSlot, WrappedTextSlot] {
  const { input, theme } = context;
  const heading = _clearWrappedAccountingSlot(
    context,
    _createLabel(
      theme,
      ["copy", "net"],
      input.copy.net,
      [540, 446, 380, 14, 3],
    ),
    obstacles,
    hasRibbon,
  );
  const unit = _clearWrappedAccountingSlot(
    context,
    _createLabel(
      theme,
      ["copy", "accountingUnit"],
      input.copy.accountingUnit,
      [540, 568, 380, 12, 1],
    ),
    obstacles,
    false,
  );
  return [heading, unit];
}

function _getNetSlots(
  context: Readonly<CarbonBuildContext>,
  obstacles: readonly StockObstacleBox[],
): TextSlot[] {
  if (!context.input.showNetAccounting) {
    return [];
  }
  const hasRibbon = context.metrics.emissionHalves.some((half) => {
    return half > 0;
  });
  const netMotion = context.input.copy.net.trim().length === 0 && hasRibbon;
  const [heading, unit] = _createNetCaptionPair(context, obstacles, hasRibbon);
  return [
    heading,
    ..._createNetQuantitySlots(context, obstacles, netMotion),
    _createOperatorMarkSlot(
      context,
      "net.subtractionMark",
      "−",
      658,
      obstacles,
      netMotion,
    ),
    _createOperatorMarkSlot(
      context,
      "net.equalsMark",
      "=",
      793,
      obstacles,
      netMotion,
    ),
    unit,
  ];
}

/** Declares operating emission rows and conditional net accounting slots. */
export function getCarbonAccountingSlots(
  context: Readonly<CarbonBuildContext>,
): TextSlot[] {
  const accountingObstacles = getCarbonAccountingObstacles(
    context.input,
    context.metrics,
  );
  const emissionObstacles = [
    ...accountingObstacles,
    ...getCarbonReleasedRibbonObstacles(context.timeline, context.metrics),
  ];
  const operationsSlot = _clearWrappedAccountingSlot(
    context,
    _createLabel(
      context.theme,
      ["copy", "operations"],
      context.input.copy.operations,
      [540, 150, 380, 14, 3],
    ),
    accountingObstacles,
    false,
  );
  return [
    operationsSlot,
    ...context.input.operatingEmissions.flatMap((row, index) => {
      return _createOneEmissionRowSlots(context, row, index, emissionObstacles);
    }),
    ..._getNetSlots(context, accountingObstacles),
  ];
}
