import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import {
  getStockSlotLineBounds,
  type StockSlotLineBox,
} from "../../../primitives/getStockSlotLineBounds";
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
  type SeedMotionKind,
  type SeedSlotDiagnostic,
} from "../SavedSeedSeasonReturnTextGeometry";
import {
  clearSeedObstacleBands,
  doesSeedCategoryContribute,
  doesSeedMotionStrictlyTighten,
  type SeedObstacle,
} from "./clearSeedObstacleBands";
import { getSeedClearanceRelations } from "./getSeedClearanceRelations";
import { getSeedHeaderSlots } from "./getSeedHeaderSlots";
import { getSeedObstacleBoxes } from "./getSeedObstacleBoxes";
import { getSeedTimelineFromTheme } from "./getSeedTimelineFromTheme";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../SavedSeedSeasonReturn.schema";

type BalanceColumnSpec = {
  key: keyof Input["balanceLabels"];
  x: number;
  envelope?: readonly string[];
};

const SEED_MOTION_KINDS: readonly SeedMotionKind[] = [
  "travel",
  "entrance",
  "exit",
];

function _deduplicate(texts: readonly string[]): string[] {
  return [...new Set(texts)];
}

function _isBlankSlot(slot: Readonly<WrappedTextSlot>): boolean {
  const texts = [slot.text, ...(slot.envelopeTexts ?? [])];
  return texts.every((text) => {
    return text.trim().length === 0;
  });
}

function _getSlotLineBands(
  slot: Readonly<WrappedTextSlot>,
): StockSlotLineBox[] {
  const texts = _deduplicate([slot.text, ...(slot.envelopeTexts ?? [])]);
  return texts.flatMap((text) => {
    return getStockSlotLineBounds({
      ...slot,
      text,
      envelopeTexts: undefined,
    });
  });
}

function _getTighteningMotionKinds(
  bands: readonly StockSlotLineBox[],
  baseRect: Readonly<StockTextRectangle>,
  allRect: Readonly<StockTextRectangle>,
  obstacles: readonly SeedObstacle[],
): SeedMotionKind[] {
  return SEED_MOTION_KINDS.filter((kind) => {
    const withoutKind = clearSeedObstacleBands(
      bands,
      baseRect,
      obstacles.filter((obstacle) => {
        return !obstacle.motions.some((motionKind) => {
          return motionKind === kind;
        });
      }),
    );
    return doesSeedMotionStrictlyTighten(withoutKind, allRect);
  });
}

function _getDifferentialDiagnostic(
  slot: Readonly<WrappedTextSlot>,
  theme: ResolvedVideoTheme,
  bands: readonly StockSlotLineBox[],
  baseRect: Readonly<StockTextRectangle>,
  allRect: Readonly<StockTextRectangle>,
  obstacles: readonly SeedObstacle[],
): SeedSlotDiagnostic | undefined {
  const boxRect = clearSeedObstacleBands(
    bands,
    baseRect,
    obstacles.filter((obstacle) => {
      return obstacle.kind === "box";
    }),
  );
  const shapeRect = clearSeedObstacleBands(
    bands,
    baseRect,
    obstacles.filter((obstacle) => {
      return obstacle.kind === "shape";
    }),
  );
  const motionKinds = _getTighteningMotionKinds(
    bands,
    baseRect,
    allRect,
    obstacles,
  );
  return getSeedSlotDiagnostic({
    theme,
    boxNeighbor: doesSeedCategoryContribute(baseRect, allRect, boxRect)
      ? createSeedNeighbor(slot.slotId, "sketch.box")
      : undefined,
    shapeNeighbor: doesSeedCategoryContribute(baseRect, allRect, shapeRect)
      ? createSeedNeighbor(slot.slotId, "sketch.shape")
      : undefined,
    motionKinds,
    motionNeighbor:
      motionKinds.length > 0
        ? createSeedNeighbor(slot.slotId, `motion.${motionKinds[0]}.easing`)
        : undefined,
  });
}

function _clearOneSeedSlot(
  slot: Readonly<WrappedTextSlot>,
  theme: ResolvedVideoTheme,
  obstacles: readonly SeedObstacle[],
): WrappedTextSlot {
  const baseRect = slot.availableBounds ?? STOCK_TEXT_CANVAS;
  if (_isBlankSlot(slot)) {
    return {
      ...slot,
      availableBounds: getIntersectedStockBounds(baseRect, baseRect),
    };
  }
  const bands = _getSlotLineBands(slot);
  const allRect = clearSeedObstacleBands(bands, baseRect, obstacles);
  const diagnostic = _getDifferentialDiagnostic(
    slot,
    theme,
    bands,
    baseRect,
    allRect,
    obstacles,
  );
  return {
    ...slot,
    availableBounds: getIntersectedStockBounds(allRect, allRect),
    ...(diagnostic ?? {}),
  };
}

function _getBalanceColumnSpecs(input: Readonly<Input>): BalanceColumnSpec[] {
  const { balanceLabels } = input;
  return [
    {
      key: "currentUse",
      x: 48,
      envelope: _deduplicate([input.crop.label, balanceLabels.currentUse]),
    },
    {
      key: "reserved",
      x: 278,
      envelope: _deduplicate([balanceLabels.reserved, balanceLabels.remaining]),
    },
    { key: "storageLoss", x: 508 },
    { key: "sown", x: 738 },
  ];
}

function _getBalanceBaseSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  return _getBalanceColumnSpecs(input).map((spec) => {
    return {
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
  });
}

function _getQuantityBaseSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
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
    return {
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
    };
  });
}

/**
 * Declares every header, season, balance, and optional quantity text slot for
 * `saved-seed-season-return` with post-clearance obstacles and symmetric
 * transitive neighbor bounds.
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
  const baseSlots = [
    ...getSeedHeaderSlots({ input, theme }),
    ..._getBalanceBaseSlots(input, theme),
    ..._getQuantityBaseSlots(input, theme),
  ];
  return withStockTextClearance(
    baseSlots,
    getSeedClearanceRelations(input),
  ).map((slot) => {
    return _clearOneSeedSlot(slot as WrappedTextSlot, theme, obstacles);
  });
}
