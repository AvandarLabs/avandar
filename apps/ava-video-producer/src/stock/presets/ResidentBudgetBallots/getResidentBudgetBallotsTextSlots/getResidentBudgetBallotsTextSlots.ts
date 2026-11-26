import {
  getBoundsClearedOfObstacles,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import {
  STOCK_TEXT_CANVAS,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  BALLOT_UNIT_HALF_STROKE,
  createBallotNeighbor,
  getBallotSlotDiagnostic,
  getBallotThemeMetrics,
  getBallotTimelineFromTheme,
  type BallotFramePose,
  type BallotThemeMetrics,
} from "../ResidentBudgetBallotsTextGeometry";
import { getBallotClearanceRelations } from "./getBallotClearanceRelations";
import { getBallotPaperSlots } from "./getBallotPaperSlots";
import {
  ballotRectangleToEdges,
  createBallotBaseSlot,
  getBallotResidentObstacles,
  getBallotSlotLineBands,
  type BallotBaseSlotSeed,
} from "./getBallotSlotHelpers";
import { getBallotTallySlots } from "./getBallotTallySlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ResidentBudgetBallots.schema";

type BallotSlotsOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
};

function _getHeaderObstacles(
  timeline: readonly BallotFramePose[],
  metrics: Readonly<BallotThemeMetrics>,
): StockObstacleBox[] {
  return getBallotResidentObstacles(timeline[0], metrics);
}

function _getFooterObstacles(
  timeline: readonly BallotFramePose[],
): StockObstacleBox[] {
  const settled = timeline[timeline.length - 1];
  return settled.papers.map((paper) => {
    return {
      xMin: paper.x - BALLOT_UNIT_HALF_STROKE,
      xMax: paper.x + paper.width + BALLOT_UNIT_HALF_STROKE,
      yMin: paper.y - BALLOT_UNIT_HALF_STROKE,
      yMax: paper.y + paper.height + BALLOT_UNIT_HALF_STROKE,
    };
  });
}

function _createClearedStaticSlot(
  seed: Readonly<BallotBaseSlotSeed>,
  theme: ResolvedVideoTheme,
  obstacles: readonly StockObstacleBox[],
  boxNeighborId?: string,
): WrappedTextSlot {
  const diagnostic = boxNeighborId
    ? getBallotSlotDiagnostic({
        theme,
        boxNeighbor: createBallotNeighbor(boxNeighborId, "sketch.box"),
      })
    : undefined;
  const base = createBallotBaseSlot(seed, theme, diagnostic);
  return {
    ...base,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getBallotSlotLineBands(base),
      initial: ballotRectangleToEdges(STOCK_TEXT_CANVAS),
      obstacles,
    }),
  };
}

function _getHeaderStaticSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  obstacles: readonly StockObstacleBox[],
): WrappedTextSlot[] {
  return [
    _createClearedStaticSlot(
      {
        fieldPath: ["labels", "example"],
        text: input.labels.example,
        x: 48,
        y: 28,
        width: 864,
        fontSize: 16,
        maxLines: 1,
      },
      theme,
      [],
    ),
    _createClearedStaticSlot(
      {
        fieldPath: ["labels", "choices"],
        text: input.labels.choices,
        x: 48,
        y: 65,
        width: 270,
        fontSize: 14,
        maxLines: 3,
      },
      theme,
      obstacles,
      "ballots.0.privacyScreen",
    ),
    _createClearedStaticSlot(
      {
        fieldPath: ["labels", "box"],
        text: input.labels.box,
        x: 350,
        y: 65,
        width: 260,
        fontSize: 14,
        maxLines: 3,
      },
      theme,
      obstacles,
      input.ballots.length >= 4 ? "ballots.3.privacyScreen" : undefined,
    ),
    _createClearedStaticSlot(
      {
        fieldPath: ["labels", "tally"],
        text: input.labels.tally,
        x: 650,
        y: 65,
        width: 262,
        fontSize: 14,
        maxLines: 3,
      },
      theme,
      obstacles,
      input.ballots.length >= 7 ? "ballots.6.privacyScreen" : undefined,
    ),
  ];
}

function _getFooterStaticSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  obstacles: readonly StockObstacleBox[],
): WrappedTextSlot[] {
  return [
    _createClearedStaticSlot(
      {
        fieldPath: ["labels", "unit"],
        text: input.labels.unit,
        x: 48,
        y: 560,
        width: 864,
        fontSize: 12,
        maxLines: 1,
      },
      theme,
      obstacles,
      "ballots.settledPaper",
    ),
    _createClearedStaticSlot(
      {
        fieldPath: ["closingNote"],
        text: input.closingNote,
        x: 48,
        y: 590,
        width: 864,
        fontSize: 16,
        maxLines: 1,
      },
      theme,
      [],
    ),
  ];
}

function _getStaticSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  metrics: Readonly<BallotThemeMetrics>,
  timeline: readonly BallotFramePose[],
): WrappedTextSlot[] {
  return [
    ..._getHeaderStaticSlots(
      input,
      theme,
      _getHeaderObstacles(timeline, metrics),
    ),
    ..._getFooterStaticSlots(input, theme, _getFooterObstacles(timeline)),
  ];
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
  const context = { input, theme, metrics, timeline };
  const rawSlots = [
    ..._getStaticSlots(input, theme, metrics, timeline),
    ...getBallotPaperSlots(context),
    ...getBallotTallySlots(context),
  ];
  return withStockTextClearance(
    rawSlots,
    getBallotClearanceRelations(input),
  ).map(_clampClearedSlot);
}
