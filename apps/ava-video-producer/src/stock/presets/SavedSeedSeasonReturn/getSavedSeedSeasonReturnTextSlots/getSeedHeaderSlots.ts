import {
  getBoundsClearedOfObstacles,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
} from "../../../primitives/stockTextSlots";
import {
  SAVED_SEED_ITEM,
  createSeedNeighbor,
  getSeedSlotDiagnostic,
} from "../SavedSeedSeasonReturnTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { Input } from "../SavedSeedSeasonReturn.schema";

type SeedHeaderSlotOptions = {
  input: Readonly<Input>;
  theme: ResolvedVideoTheme;
  obstacles: readonly StockObstacleBox[];
};

type SlotSpec = Readonly<{
  path: readonly string[];
  text: string;
  x: number;
  y: number;
  width: number;
  size: FitTextSize;
  maxLines: number;
  envelope?: readonly string[];
  diagnostic?: ReturnType<typeof getSeedSlotDiagnostic>;
}>;

const CANVAS_EDGES = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.height,
} as const;

function _buildClearedSlot(
  theme: ResolvedVideoTheme,
  obstacles: readonly StockObstacleBox[],
  spec: SlotSpec,
): WrappedTextSlot {
  const baseSlot: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      SAVED_SEED_ITEM,
      spec.path,
      spec.text,
      spec.x,
      spec.y,
      spec.width,
      spec.size,
      spec.maxLines,
    ),
    ...(spec.envelope ? { envelopeTexts: spec.envelope } : {}),
  };
  const texts = [
    ...new Set([baseSlot.text, ...(baseSlot.envelopeTexts ?? [])]),
  ];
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
    ...spec.diagnostic,
  };
}

function _getTopHeaderSpecs(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): SlotSpec[] {
  const cropDiag = getSeedSlotDiagnostic({
    theme,
    shapeNeighbor: createSeedNeighbor("crop.symbol", "sketch.shape"),
  });
  return [
    {
      path: ["evidenceLabel"],
      text: input.evidenceLabel,
      x: 48,
      y: 40,
      width: 864,
      size: 14,
      maxLines: 2,
      diagnostic: cropDiag,
    },
    {
      path: ["crop", "label"],
      text: input.crop.label,
      x: 48,
      y: 85,
      width: 350,
      size: 16,
      maxLines: 3,
      diagnostic: cropDiag,
    },
    {
      path: ["crop", "unitLabel"],
      text: input.crop.unitLabel,
      x: 445,
      y: 85,
      width: 180,
      size: 14,
      maxLines: 3,
      diagnostic: cropDiag,
    },
  ];
}

function _getChoiceSpecs(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): SlotSpec[] {
  const choiceDiag = getSeedSlotDiagnostic({
    theme,
    shapeNeighbor: createSeedNeighbor("crop.symbol", "sketch.shape"),
    motionKinds: ["travel"],
    motionNeighbor: createSeedNeighbor(
      "cultivator.hand",
      "motion.travel.easing",
    ),
  });
  return [
    {
      path: ["cultivator", "label"],
      text: input.cultivator.label,
      x: 635,
      y: 85,
      width: 277,
      size: 14,
      maxLines: 3,
    },
    {
      path: ["cultivator", "choiceLabel"],
      text: input.cultivator.choiceLabel,
      x: 48,
      y: 151,
      width: 864,
      size: 16,
      maxLines: 2,
      diagnostic: choiceDiag,
    },
  ];
}

function _getSeasonSpec(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): SlotSpec {
  const seasonDiag = getSeedSlotDiagnostic({
    theme,
    boxNeighbor: createSeedNeighbor("seed.plot", "sketch.box"),
    shapeNeighbor: createSeedNeighbor("seed.jar", "sketch.shape"),
    motionKinds:
      input.crop.sownQuantity > 0 ? ["travel", "entrance"] : ["travel"],
    motionNeighbor: createSeedNeighbor(
      "cultivator.hand",
      "motion.travel.easing",
    ),
  });
  return {
    path: ["seasons", "harvestLabel"],
    text: input.seasons.harvestLabel,
    x: 48,
    y: 204,
    width: 864,
    size: 16,
    maxLines: 2,
    envelope: [
      ...new Set([
        input.seasons.harvestLabel,
        input.seasons.storageLabel,
        input.seasons.plantingLabel,
      ]),
    ],
    diagnostic: seasonDiag,
  };
}

/**
 * Declares cleared top header, cultivator choice, and seasonal caption slots
 * for `saved-seed-season-return`.
 */
export function getSeedHeaderSlots({
  input,
  theme,
  obstacles,
}: Readonly<SeedHeaderSlotOptions>): WrappedTextSlot[] {
  const specs = [
    ..._getTopHeaderSpecs(input, theme),
    ..._getChoiceSpecs(input, theme),
    _getSeasonSpec(input, theme),
  ];
  return specs.map((spec) => {
    return _buildClearedSlot(theme, obstacles, spec);
  });
}
