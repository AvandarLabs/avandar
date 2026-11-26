import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import {
  STOCK_TEXT_CANVAS,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  createBallotNeighbor,
  getBallotSlotDiagnostic,
  getBallotThemeMetrics,
  getBallotTimelineFromTheme,
  type BallotMotionKind,
} from "../ResidentBudgetBallotsTextGeometry";
import {
  clearBallotObstacleBands,
  doesBallotCategoryContribute,
  doesBallotMotionStrictlyTighten,
  type BallotObstacle,
} from "./clearBallotObstacleBands";
import { getBallotClearanceRelations } from "./getBallotClearanceRelations";
import {
  clearBallotPaperSlot,
  getBallotPaperBaseSlots,
} from "./getBallotPaperSlots";
import {
  createBallotBaseSlot,
  getBallotSlotLineBands,
  isBlankBallotSlot,
} from "./getBallotSlotHelpers";
import { getBallotStaticSceneObstacles } from "./getBallotStaticSceneObstacles";
import {
  clearBallotTallySlot,
  getBallotTallyBaseSlots,
  type BallotTallyContext,
} from "./getBallotTallySlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { StockSlotLineBox } from "../../../primitives/getStockSlotLineBounds";
import type { Input } from "../ResidentBudgetBallots.schema";

type BallotSlotsOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
};

type StaticHeaderTuple = readonly [
  ReadonlyArray<string | number>,
  string,
  number,
  number,
  number,
  FitTextSize,
  number,
];

const STATIC_SLOT_IDS = new Set([
  "labels.example",
  "labels.choices",
  "labels.box",
  "labels.tally",
  "labels.unit",
  "closingNote",
]);

const STATIC_MOTION_KINDS: readonly BallotMotionKind[] = ["travel", "exit"];

function _getHeaderBaseSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  const rows: readonly StaticHeaderTuple[] = [
    [["labels", "example"], input.labels.example, 48, 28, 864, 16, 1],
    [["labels", "choices"], input.labels.choices, 48, 65, 270, 14, 3],
    [["labels", "box"], input.labels.box, 350, 65, 260, 14, 3],
    [["labels", "tally"], input.labels.tally, 650, 65, 262, 14, 3],
    [["labels", "unit"], input.labels.unit, 48, 560, 864, 12, 1],
    [["closingNote"], input.closingNote, 48, 590, 864, 16, 1],
  ];
  return rows.map(([fieldPath, text, x, y, width, fontSize, maxLines]) => {
    return createBallotBaseSlot(
      { fieldPath, text, x, y, width, fontSize, maxLines },
      theme,
    );
  });
}

function _getStaticMotionKinds(
  bands: readonly StockSlotLineBox[],
  baseRect: Readonly<StockTextRectangle>,
  allRect: Readonly<StockTextRectangle>,
  obstacles: readonly BallotObstacle[],
): BallotMotionKind[] {
  return STATIC_MOTION_KINDS.filter((kind) => {
    const withoutKind = clearBallotObstacleBands(
      bands,
      baseRect,
      obstacles.filter((item) => {
        return !item.motions.some((motion) => {
          return motion === kind;
        });
      }),
    );
    return doesBallotMotionStrictlyTighten(withoutKind, allRect);
  });
}

function _getStaticSlotDiagnostic(
  slot: Readonly<WrappedTextSlot>,
  theme: ResolvedVideoTheme,
  bands: readonly StockSlotLineBox[],
  baseRect: Readonly<StockTextRectangle>,
  allRect: Readonly<StockTextRectangle>,
  obstacles: readonly BallotObstacle[],
): ReturnType<typeof getBallotSlotDiagnostic> {
  const boxRect = clearBallotObstacleBands(
    bands,
    baseRect,
    obstacles.filter((item) => {
      return item.kind === "box";
    }),
  );
  const shapeRect = clearBallotObstacleBands(
    bands,
    baseRect,
    obstacles.filter((item) => {
      return item.kind === "shape";
    }),
  );
  const motionKinds = _getStaticMotionKinds(
    bands,
    baseRect,
    allRect,
    obstacles,
  );
  return getBallotSlotDiagnostic({
    theme,
    boxNeighbor: doesBallotCategoryContribute(baseRect, allRect, boxRect)
      ? createBallotNeighbor(slot.slotId, "sketch.box")
      : undefined,
    shapeNeighbor: doesBallotCategoryContribute(baseRect, allRect, shapeRect)
      ? createBallotNeighbor(slot.slotId, "sketch.shape")
      : undefined,
    motionKinds,
    motionNeighbor:
      motionKinds.length > 0
        ? createBallotNeighbor(slot.slotId, `motion.${motionKinds[0]}.easing`)
        : undefined,
  });
}

function _clearStaticBallotSlot(
  slot: Readonly<WrappedTextSlot>,
  theme: ResolvedVideoTheme,
  obstacles: readonly BallotObstacle[],
): WrappedTextSlot {
  const baseRect = slot.availableBounds ?? STOCK_TEXT_CANVAS;
  if (isBlankBallotSlot(slot)) {
    return {
      ...slot,
      availableBounds: getIntersectedStockBounds(baseRect, baseRect),
    };
  }
  const bands = getBallotSlotLineBands(slot);
  const allRect = clearBallotObstacleBands(bands, baseRect, obstacles);
  const diagnostic = _getStaticSlotDiagnostic(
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

function _clearOneBallotSlot(
  slot: Readonly<TextSlot>,
  staticTextBands: readonly StockSlotLineBox[],
  tallyBands: readonly StockSlotLineBox[],
  staticObstacles: readonly BallotObstacle[],
  context: Readonly<BallotTallyContext>,
): TextSlot {
  if (STATIC_SLOT_IDS.has(slot.slotId)) {
    return _clearStaticBallotSlot(
      slot as WrappedTextSlot,
      context.theme,
      staticObstacles,
    );
  }
  const [group, rawIndex] = slot.fieldPath;
  if (group === "ballots" && typeof rawIndex === "number") {
    return clearBallotPaperSlot(
      slot as WrappedTextSlot,
      rawIndex,
      tallyBands,
      context,
    );
  }
  const columnIndex =
    group === "projects" && typeof rawIndex === "number"
      ? rawIndex
      : context.input.projects.length;
  return clearBallotTallySlot(slot, columnIndex, staticTextBands, context);
}

/**
 * Declares every painted text slot in `resident-budget-ballots` from authored
 * input and resolved theme tokens without importing React or motion hooks.
 */
export function getResidentBudgetBallotsTextSlots({
  input,
  theme,
}: Readonly<BallotSlotsOptions>): TextSlot[] {
  const metrics = getBallotThemeMetrics(theme);
  const timeline = getBallotTimelineFromTheme(input, theme);
  const context: BallotTallyContext = { input, theme, metrics, timeline };
  const staticBase = _getHeaderBaseSlots(input, theme);
  const paperBase = getBallotPaperBaseSlots(context);
  const tallyBase = getBallotTallyBaseSlots(context);
  const staticTextBands = staticBase.flatMap(getBallotSlotLineBands);
  const tallyBands = tallyBase.flatMap(getBallotSlotLineBands);
  const staticObstacles = getBallotStaticSceneObstacles(
    input,
    timeline,
    metrics,
    tallyBands,
  );
  return withStockTextClearance(
    [...staticBase, ...paperBase, ...tallyBase],
    getBallotClearanceRelations(input),
  ).map((slot) => {
    return _clearOneBallotSlot(
      slot,
      staticTextBands,
      tallyBands,
      staticObstacles,
      context,
    );
  });
}
