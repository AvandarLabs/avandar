import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import {
  getStockSlotLineBounds,
  type StockSlotLineBox,
} from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  createReunionNeighbor,
  getReunionSlotDiagnostic,
  getReunionThemeMetrics,
  getReunionTimelineFromTheme,
  type ReunionFramePose,
  type ReunionMotionKind,
  type ReunionSlotDiagnostic,
  type ReunionThemeMetrics,
} from "../VoluntaryFamilyReunionTextGeometry";
import { clearReunionMemberSlot } from "./clearReunionMemberSlot";
import {
  clearReunionObstacleBands,
  doesReunionCategoryContribute,
  doesReunionMotionStrictlyTighten,
  type ReunionObstacle,
} from "./clearReunionObstacleBands";
import {
  getReunionCardInnerRect,
  getReunionInvitationSlots,
  getReunionMemberSlots,
  getReunionOuterSlotEntries,
  type ReunionBaseSlotEntry,
} from "./getReunionCardAndMemberSlots";
import { getReunionClearanceRelations } from "./getReunionClearanceRelations";
import {
  getReunionCardObstacles,
  getReunionOuterObstacles,
  getReunionStaticOuterObstacles,
} from "./getReunionObstacles";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../VoluntaryFamilyReunion.schema";

type ReunionClearContext = {
  theme: ResolvedVideoTheme;
  timeline: readonly ReunionFramePose[];
  metrics: ReunionThemeMetrics;
  staticOuterObstacles: readonly ReunionObstacle[];
  outerObstacles: readonly ReunionObstacle[];
  cardHeadingObstacles: readonly [
    readonly ReunionObstacle[],
    readonly ReunionObstacle[],
  ];
  cardAcceptanceObstacles: readonly [
    readonly ReunionObstacle[],
    readonly ReunionObstacle[],
  ];
  memberBandsByIndex: ReadonlyMap<number, readonly StockTextRectangle[]>;
  metaById: ReadonlyMap<string, Omit<ReunionBaseSlotEntry, "slot">>;
};

function _getCategoryRect(
  bands: readonly StockSlotLineBox[],
  baseRect: Readonly<StockTextRectangle>,
  obstacles: readonly ReunionObstacle[],
  kind: "box" | "shape",
): StockTextRectangle {
  return clearReunionObstacleBands(
    bands,
    baseRect,
    obstacles.filter((obstacle) => {
      return obstacle.kind === kind;
    }),
  );
}

function _getStaticDiagnostic(
  slot: Readonly<WrappedTextSlot>,
  insideCard: boolean,
  theme: ResolvedVideoTheme,
  bands: readonly StockSlotLineBox[],
  baseRect: Readonly<StockTextRectangle>,
  allRect: Readonly<StockTextRectangle>,
  obstacles: readonly ReunionObstacle[],
): ReunionSlotDiagnostic | undefined {
  const boxRect = _getCategoryRect(bands, baseRect, obstacles, "box");
  const shapeRect = _getCategoryRect(bands, baseRect, obstacles, "shape");
  const withoutTravel = clearReunionObstacleBands(
    bands,
    baseRect,
    obstacles.filter((obstacle) => {
      return obstacle.motions.length === 0;
    }),
  );
  const motionKinds: ReunionMotionKind[] = doesReunionMotionStrictlyTighten(
    withoutTravel,
    allRect,
  )
    ? ["travel"]
    : [];
  const boxContributes =
    insideCard || doesReunionCategoryContribute(baseRect, allRect, boxRect);
  return getReunionSlotDiagnostic({
    theme,
    boxNeighbor: boxContributes
      ? createReunionNeighbor(slot.slotId, "sketch.box")
      : undefined,
    shapeNeighbor: doesReunionCategoryContribute(baseRect, allRect, shapeRect)
      ? createReunionNeighbor(slot.slotId, "sketch.shape")
      : undefined,
    motionKinds,
    motionNeighbor:
      motionKinds.length > 0
        ? createReunionNeighbor(slot.slotId, "motion.travel.easing")
        : undefined,
  });
}

function _clearStaticOrCardSlot(
  slot: Readonly<WrappedTextSlot>,
  meta: Readonly<Omit<ReunionBaseSlotEntry, "slot">> | undefined,
  context: Readonly<ReunionClearContext>,
): WrappedTextSlot {
  const initialRect = slot.availableBounds ?? STOCK_TEXT_CANVAS;
  const cardGroupIndex = meta?.cardGroupIndex;
  const insideCard = cardGroupIndex !== undefined;
  const baseRect = insideCard
    ? getIntersectedStockBounds(
        initialRect,
        getReunionCardInnerRect(slot, cardGroupIndex, context.metrics),
      )
    : initialRect;
  if (slot.text.trim().length === 0) {
    return {
      ...slot,
      availableBounds: getIntersectedStockBounds(baseRect, baseRect),
    };
  }
  const obstacles = insideCard
    ? meta?.isAcceptance
      ? context.cardAcceptanceObstacles[cardGroupIndex]
      : context.cardHeadingObstacles[cardGroupIndex]
    : context.outerObstacles;
  const bands = getStockSlotLineBounds(slot);
  const allRect = clearReunionObstacleBands(bands, baseRect, obstacles);
  const diagnostic = _getStaticDiagnostic(
    slot,
    insideCard,
    context.theme,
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

function _createMemberBandsMap(
  entries: readonly ReunionBaseSlotEntry[],
): Map<number, readonly StockTextRectangle[]> {
  return new Map(
    entries.flatMap((entry) => {
      if (entry.memberGlobalIndex === undefined) {
        return [];
      }
      const bands = getStockSlotLineBounds(entry.slot).map((band) => {
        return {
          x: band.xMin,
          y: band.yMin,
          width: band.xMax - band.xMin,
          height: band.yMax - band.yMin,
        };
      });
      return [[entry.memberGlobalIndex, bands] as const];
    }),
  );
}

function _createClearContext(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  timeline: readonly ReunionFramePose[],
  entries: readonly ReunionBaseSlotEntry[],
): ReunionClearContext {
  const metrics = getReunionThemeMetrics(theme);
  const numMembers = input.groups.reduce((sum, group) => {
    return sum + group.members.length;
  }, 0);
  return {
    theme,
    timeline,
    metrics,
    staticOuterObstacles: getReunionStaticOuterObstacles(numMembers, metrics),
    outerObstacles: getReunionOuterObstacles(timeline, numMembers, metrics),
    cardHeadingObstacles: [
      getReunionCardObstacles(timeline, 0, false, metrics),
      getReunionCardObstacles(timeline, 1, false, metrics),
    ],
    cardAcceptanceObstacles: [
      getReunionCardObstacles(timeline, 0, true, metrics),
      getReunionCardObstacles(timeline, 1, true, metrics),
    ],
    memberBandsByIndex: _createMemberBandsMap(entries),
    metaById: new Map(
      entries.map(
        ({ slot, cardGroupIndex, isAcceptance, memberGlobalIndex }) => {
          return [
            slot.slotId,
            { cardGroupIndex, isAcceptance, memberGlobalIndex },
          ];
        },
      ),
    ),
  };
}

/**
 * Declares meeting label, group captions, invitation card copy, optional
 * moving member labels, and scenario caption for `voluntary-family-reunion`.
 */
export function getVoluntaryFamilyReunionTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const timeline = getReunionTimelineFromTheme(input, theme);
  const { meetingEntry, groupEntries, scenarioEntry } =
    getReunionOuterSlotEntries(input, theme);
  const entries: ReunionBaseSlotEntry[] = [
    meetingEntry,
    ...groupEntries,
    ...getReunionInvitationSlots(input, theme),
    ...getReunionMemberSlots(input, theme, timeline),
    scenarioEntry,
  ];
  const context = _createClearContext(input, theme, timeline, entries);
  return withStockTextClearance(
    entries.map((entry) => {
      return entry.slot;
    }),
    getReunionClearanceRelations(input),
  ).map((slot) => {
    const wrapped = slot as WrappedTextSlot;
    const meta = context.metaById.get(wrapped.slotId);
    if (meta?.memberGlobalIndex !== undefined) {
      return clearReunionMemberSlot({
        slot: wrapped,
        theme: context.theme,
        timeline: context.timeline,
        staticOuterObstacles: context.staticOuterObstacles,
        memberBandsByIndex: context.memberBandsByIndex,
        metrics: context.metrics,
        globalIndex: meta.memberGlobalIndex,
      });
    }
    return _clearStaticOrCardSlot(wrapped, meta, context);
  });
}
