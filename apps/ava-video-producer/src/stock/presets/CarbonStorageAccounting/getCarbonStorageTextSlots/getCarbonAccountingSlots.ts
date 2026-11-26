import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  getStockTextPaint,
} from "../../../primitives/stockTextSlots";
import {
  CARBON_STORAGE_ITEM,
  createCarbonNeighbor,
  getCarbonNativeSecondaryRole,
  getCarbonSlotDiagnostic,
} from "../CarbonStorageAccountingTextGeometry";
import { getCarbonAccountingObstacles } from "./getCarbonObstacles";
import type {
  SingleLineTextSlot,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { CarbonBuildContext } from "./getCarbonPhysicalSlots";

const CANVAS_EDGES = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.height,
} as const;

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
      initial: CANVAS_EDGES,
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

function _buildOperatorMarkSlot(
  context: Readonly<CarbonBuildContext>,
  slotId: string,
  text: string,
  x: number,
  obstacles: readonly StockObstacleBox[],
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
      initial: CANVAS_EDGES,
      obstacles,
    }),
    ...getCarbonSlotDiagnostic({
      theme: context.theme,
      shapeNeighbor: createCarbonNeighbor("net.bracket", "sketch.shape"),
    }),
  };
}

function _getEmissionRowSlots(
  context: Readonly<CarbonBuildContext>,
  obstacles: readonly StockObstacleBox[],
): WrappedTextSlot[] {
  const { input, theme } = context;
  return input.operatingEmissions.flatMap((row, index) => {
    const baseY = 204 + index * 80;
    return [
      _clearWrappedAccountingSlot(
        context,
        getStockLabelSlot(
          theme,
          CARBON_STORAGE_ITEM,
          ["operatingEmissions", index, "label"],
          row.label,
          540,
          baseY,
          170,
          12,
          3,
        ),
        obstacles,
        true,
      ),
      _clearWrappedAccountingSlot(
        context,
        getStockLabelSlot(
          theme,
          CARBON_STORAGE_ITEM,
          ["operatingEmissions", index, "tonnesCO2e"],
          String(row.tonnesCO2e),
          730,
          baseY,
          180,
          12,
          3,
        ),
        obstacles,
        true,
      ),
      _clearWrappedAccountingSlot(
        context,
        {
          ...getStockLabelSlot(
            theme,
            CARBON_STORAGE_ITEM,
            ["operatingEmissions", index, "unit"],
            input.copy.accountingUnit,
            730,
            248 + index * 80,
            180,
            12,
            1,
          ),
          fieldPath: ["copy", "accountingUnit"],
        },
        obstacles,
        true,
      ),
    ];
  });
}

function _getNetSlots(
  context: Readonly<CarbonBuildContext>,
  obstacles: readonly StockObstacleBox[],
): TextSlot[] {
  const { input, theme } = context;
  if (!input.showNetAccounting) {
    return [];
  }
  const retained =
    input.capture.capturedTonnesCO2 - input.capture.releasedTonnesCO2;
  const emissions = input.operatingEmissions.reduce((sum, row) => {
    return sum + row.tonnesCO2e;
  }, 0);
  const quantities: ReadonlyArray<
    Readonly<{
      slotId: string;
      fieldPath: ReadonlyArray<string | number>;
      value: number;
      index: number;
    }>
  > = [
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
  ];
  return [
    _clearWrappedAccountingSlot(
      context,
      getStockLabelSlot(
        theme,
        CARBON_STORAGE_ITEM,
        ["copy", "net"],
        input.copy.net,
        540,
        446,
        380,
        14,
        3,
      ),
      obstacles,
      false,
    ),
    ...quantities.map(({ slotId, fieldPath, value, index }) => {
      return _clearWrappedAccountingSlot(
        context,
        {
          ...getStockLabelSlot(
            theme,
            CARBON_STORAGE_ITEM,
            fieldPath,
            String(value),
            540 + index * 135,
            510,
            110,
            12,
            3,
          ),
          slotId,
        },
        obstacles,
        false,
      );
    }),
    _buildOperatorMarkSlot(context, "net.subtractionMark", "−", 658, obstacles),
    _buildOperatorMarkSlot(context, "net.equalsMark", "=", 793, obstacles),
    _clearWrappedAccountingSlot(
      context,
      getStockLabelSlot(
        theme,
        CARBON_STORAGE_ITEM,
        ["copy", "accountingUnit"],
        input.copy.accountingUnit,
        540,
        568,
        380,
        12,
        1,
      ),
      obstacles,
      false,
    ),
  ];
}

/** Declares operating emission rows and conditional net accounting slots. */
export function getCarbonAccountingSlots(
  context: Readonly<CarbonBuildContext>,
): TextSlot[] {
  const obstacles = getCarbonAccountingObstacles(
    context.input,
    context.metrics,
  );
  const operationsSlot = _clearWrappedAccountingSlot(
    context,
    getStockLabelSlot(
      context.theme,
      CARBON_STORAGE_ITEM,
      ["copy", "operations"],
      context.input.copy.operations,
      540,
      150,
      380,
      14,
      3,
    ),
    obstacles,
    false,
  );
  return [
    operationsSlot,
    ..._getEmissionRowSlots(context, obstacles),
    ..._getNetSlots(context, obstacles),
  ];
}
