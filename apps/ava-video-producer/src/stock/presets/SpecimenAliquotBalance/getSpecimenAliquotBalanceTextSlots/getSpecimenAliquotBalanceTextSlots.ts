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
import {
  SPECIMEN_ALIQUOT_BALANCE_ITEM,
  createSpecimenNeighbor,
  getSpecimenSlotDiagnostic,
  getSpecimenThemeMetrics,
  getSpecimenTimelineFromTheme,
  type SpecimenMotionKind,
  type SpecimenSlotDiagnostic,
} from "../SpecimenAliquotBalanceTextGeometry";
import {
  clearSpecimenObstacleBands,
  doesSpecimenCategoryContribute,
  doesSpecimenMotionStrictlyTighten,
  type SpecimenObstacle,
} from "./clearSpecimenObstacleBands";
import { getSpecimenClearanceRelations } from "./getSpecimenClearanceRelations";
import { getSpecimenLedgerAndEquationSlots } from "./getSpecimenLedgerAndEquationSlots";
import { getSpecimenObstaclesForPoses } from "./getSpecimenObstaclesForPoses";
import { getSpecimenTubeSlots } from "./getSpecimenTubeSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../SpecimenAliquotBalance.schema";

type SpecimenClearContext = Readonly<{
  theme: ResolvedVideoTheme;
  visibleObstacles: readonly SpecimenObstacle[];
  equationObstacles: readonly SpecimenObstacle[];
  animatedValueSlotIds: ReadonlySet<string>;
}>;

function _isBlankSlot(slot: Readonly<WrappedTextSlot>): boolean {
  const texts = [slot.text, ...(slot.envelopeTexts ?? [])];
  return texts.every((text) => {
    return text.trim().length === 0;
  });
}

function _getAllSlotBands(slot: Readonly<WrappedTextSlot>): StockSlotLineBox[] {
  const texts = [...new Set([slot.text, ...(slot.envelopeTexts ?? [])])];
  return texts.flatMap((text) => {
    return getStockSlotLineBounds({
      ...slot,
      text,
      envelopeTexts: undefined,
    });
  });
}

function _getSlotDiagnostic(
  slot: Readonly<WrappedTextSlot>,
  context: Readonly<SpecimenClearContext>,
  bands: readonly StockSlotLineBox[],
  baseRect: Readonly<StockTextRectangle>,
  allRect: Readonly<StockTextRectangle>,
  obstacles: readonly SpecimenObstacle[],
): SpecimenSlotDiagnostic | undefined {
  const shapeRect = clearSpecimenObstacleBands(
    bands,
    baseRect,
    obstacles.filter((obstacle) => {
      return obstacle.kind === "shape";
    }),
  );
  const withoutEntrance = clearSpecimenObstacleBands(
    bands,
    baseRect,
    obstacles.filter((obstacle) => {
      return obstacle.motions.length === 0;
    }),
  );
  const motionKinds: SpecimenMotionKind[] =
    context.animatedValueSlotIds.has(slot.slotId) ||
    doesSpecimenMotionStrictlyTighten(withoutEntrance, allRect)
      ? ["entrance"]
      : [];
  return getSpecimenSlotDiagnostic({
    theme: context.theme,
    shapeNeighbor: doesSpecimenCategoryContribute(baseRect, allRect, shapeRect)
      ? createSpecimenNeighbor(slot.slotId, "sketch.shape")
      : undefined,
    motionKinds,
    motionNeighbor:
      motionKinds.length > 0
        ? createSpecimenNeighbor(slot.slotId, "motion.entrance.easing")
        : undefined,
  });
}

function _clearSpecimenSlot(
  slot: Readonly<WrappedTextSlot>,
  context: Readonly<SpecimenClearContext>,
): WrappedTextSlot {
  const baseRect = slot.availableBounds ?? STOCK_TEXT_CANVAS;
  if (_isBlankSlot(slot)) {
    return {
      ...slot,
      availableBounds: getIntersectedStockBounds(baseRect, baseRect),
    };
  }
  const obstacles =
    slot.slotId === "equation"
      ? context.equationObstacles
      : context.visibleObstacles;
  const bands = _getAllSlotBands(slot);
  const allRect = clearSpecimenObstacleBands(bands, baseRect, obstacles);
  const diagnostic = _getSlotDiagnostic(
    slot,
    context,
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

function _getCaptionSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  return [
    getStockLabelSlot(
      theme,
      SPECIMEN_ALIQUOT_BALANCE_ITEM,
      ["sceneLabel"],
      input.sceneLabel,
      50,
      40,
      850,
      14,
      2,
    ),
    getStockLabelSlot(
      theme,
      SPECIMEN_ALIQUOT_BALANCE_ITEM,
      ["unitLabel"],
      input.unitLabel,
      50,
      90,
      620,
      16,
      2,
    ),
  ];
}

function _createClearContext(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): SpecimenClearContext {
  const timeline = getSpecimenTimelineFromTheme(input, theme);
  const metrics = getSpecimenThemeMetrics(theme);
  return {
    theme,
    visibleObstacles: getSpecimenObstaclesForPoses(
      input,
      timeline.filter((pose) => {
        return pose.visible;
      }),
      metrics,
    ),
    equationObstacles: getSpecimenObstaclesForPoses(
      input,
      timeline.filter((pose) => {
        return pose.equationVisible;
      }),
      metrics,
    ),
    animatedValueSlotIds: new Set<string>([
      "parent.volume",
      "ledger.transferred",
      "ledger.remainder",
      ...input.aliquots.map((_aliquot, index) => {
        return `aliquots.${index}.volume`;
      }),
    ]),
  };
}

/**
 * Declares caption, tube volume/label/ID, ledger, and conditional equation
 * text slots for `specimen-aliquot-balance` with post-clearance obstacles and
 * symmetric transitive neighbor bounds.
 */
export function getSpecimenAliquotBalanceTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const totalTransferred = input.aliquots.reduce((total, aliquot) => {
    return total + aliquot.volume;
  }, 0);
  const settledRemainder = input.parent.volume - totalTransferred;
  const clearContext = _createClearContext(input, theme);
  const baseSlots = [
    ..._getCaptionSlots(input, theme),
    ...getSpecimenTubeSlots({ input, theme, settledRemainder }),
    ...getSpecimenLedgerAndEquationSlots({
      input,
      theme,
      totalTransferred,
      settledRemainder,
    }),
  ];
  return withStockTextClearance(
    baseSlots,
    getSpecimenClearanceRelations(input),
  ).map((slot) => {
    return _clearSpecimenSlot(slot as WrappedTextSlot, clearContext);
  });
}
