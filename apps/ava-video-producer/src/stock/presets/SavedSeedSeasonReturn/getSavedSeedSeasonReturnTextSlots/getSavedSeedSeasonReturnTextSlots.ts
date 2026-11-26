import {
  getBoundsClearedOfObstacles,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import { getSeedBalancesFromInput } from "../getSeedBalancesFromInput";
import {
  SAVED_SEED_ITEM,
  createSeedNeighbor,
  getSeedSlotDiagnostic,
  getSeedThemeMetrics,
} from "../SavedSeedSeasonReturnTextGeometry";
import { getSeedClearanceRelations } from "./getSeedClearanceRelations";
import { getSeedHeaderSlots } from "./getSeedHeaderSlots";
import { getSeedObstacleBoxes } from "./getSeedObstacleBoxes";
import { getSeedTimelineFromTheme } from "./getSeedTimelineFromTheme";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../SavedSeedSeasonReturn.schema";

type BalanceColumnSpec = {
  key: keyof Input["balanceLabels"];
  x: number;
  envelope?: readonly string[];
  hasPlotBox: boolean;
  hasFurrowEntrance: boolean;
};

const CANVAS_EDGES = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.height,
} as const;

function _deduplicate(texts: readonly string[]): string[] {
  return [...new Set(texts)];
}

function _clearSlot(
  baseSlot: WrappedTextSlot,
  obstacles: readonly StockObstacleBox[],
  diagnostic: ReturnType<typeof getSeedSlotDiagnostic>,
): WrappedTextSlot {
  const texts = _deduplicate([
    baseSlot.text,
    ...(baseSlot.envelopeTexts ?? []),
  ]);
  const bands = texts.flatMap((text) => {
    return getStockSlotLineBounds({
      ...baseSlot,
      text,
      envelopeTexts: undefined,
    });
  });
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands,
      initial: CANVAS_EDGES,
      obstacles,
    }),
    ...diagnostic,
  };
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

function _getBalanceColumnSpecs(input: Readonly<Input>): BalanceColumnSpec[] {
  const { balanceLabels } = input;
  return [
    {
      key: "currentUse",
      x: 48,
      envelope: _deduplicate([input.crop.label, balanceLabels.currentUse]),
      hasPlotBox: false,
      hasFurrowEntrance: false,
    },
    {
      key: "reserved",
      x: 278,
      envelope: _deduplicate([balanceLabels.reserved, balanceLabels.remaining]),
      hasPlotBox: false,
      hasFurrowEntrance: false,
    },
    {
      key: "storageLoss",
      x: 508,
      hasPlotBox: false,
      hasFurrowEntrance: false,
    },
    {
      key: "sown",
      x: 738,
      hasPlotBox: true,
      hasFurrowEntrance: input.crop.sownQuantity > 0,
    },
  ];
}

function _getBalanceSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  obstacles: readonly StockObstacleBox[],
): WrappedTextSlot[] {
  return _getBalanceColumnSpecs(input).map((spec) => {
    const baseSlot: WrappedTextSlot = {
      ...getStockLabelSlot(
        theme,
        SAVED_SEED_ITEM,
        ["balanceLabels", spec.key],
        input.balanceLabels[spec.key],
        spec.x,
        450,
        200,
        14,
        4,
      ),
      ...(spec.envelope ? { envelopeTexts: spec.envelope } : {}),
    };
    return _clearSlot(
      baseSlot,
      obstacles,
      getSeedSlotDiagnostic({
        theme,
        boxNeighbor: spec.hasPlotBox
          ? createSeedNeighbor("seed.plot", "sketch.box")
          : undefined,
        shapeNeighbor: createSeedNeighbor("seed.containers", "sketch.shape"),
        motionKinds: spec.hasFurrowEntrance
          ? ["travel", "entrance"]
          : ["travel"],
        motionNeighbor: createSeedNeighbor(
          "seed.transfers",
          "motion.travel.easing",
        ),
      }),
    );
  });
}

function _getQuantitySlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  obstacles: readonly StockObstacleBox[],
): WrappedTextSlot[] {
  if (!input.showQuantities) {
    return [];
  }
  const { harvest, current, reserve, loss, remaining, sown } =
    getSeedBalancesFromInput(input);
  const format = (hundredths: number) => {
    return `${hundredths / 100} ${input.crop.unitLabel}`;
  };
  const columnStates = [
    [format(harvest), format(current)],
    [format(0), format(reserve), format(reserve - loss), format(remaining)],
    [format(0), format(loss)],
    [format(0), format(sown)],
  ];
  return columnStates.map((states, index) => {
    const uniqueStates = _deduplicate(states);
    return _clearSlot(
      {
        ...getStockLabelSlot(
          theme,
          SAVED_SEED_ITEM,
          ["quantities", index],
          uniqueStates[uniqueStates.length - 1],
          48 + index * 230,
          535,
          200,
          14,
          3,
        ),
        envelopeTexts: uniqueStates,
      },
      obstacles,
      undefined,
    );
  });
}

/**
 * Declares every header, season, balance, and optional quantity text slot for
 * `saved-seed-season-return` with obstacle clearance and symmetric neighbor
 * bounds.
 */
export function getSavedSeedSeasonReturnTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const timeline = getSeedTimelineFromTheme(input, theme);
  const metrics = getSeedThemeMetrics(theme);
  const obstacles = getSeedObstacleBoxes({ input, timeline, metrics });
  const slots = [
    ...getSeedHeaderSlots({ input, theme, obstacles }),
    ..._getBalanceSlots(input, theme, obstacles),
    ..._getQuantitySlots(input, theme, obstacles),
  ];
  return withStockTextClearance(slots, getSeedClearanceRelations(input)).map(
    _clampClearedSlot,
  );
}
