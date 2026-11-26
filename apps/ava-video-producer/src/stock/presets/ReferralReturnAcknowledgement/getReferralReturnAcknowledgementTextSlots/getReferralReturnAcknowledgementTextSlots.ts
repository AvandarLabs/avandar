import { withStockTextClearance } from "../../../primitives/stockTextSlots";
import {
  getReturnThemeMetrics,
  getReturnTimelineFromTheme,
  type ReturnFramePose,
  type ReturnMotionKind,
  type ReturnObstacle,
  type ReturnThemeMetrics,
} from "../ReferralReturnAcknowledgementTextGeometry";
import { getReturnClearanceRelations } from "./getReturnClearanceRelations";
import { getReturnLaneDynamicObstacles } from "./getReturnLaneObstacles";
import {
  clearReturnPersonSlot,
  clearReturnStateCaptionSlot,
  clearReturnStaticSlot,
  getReturnLaneBaseSlots,
  type ReturnLaneContext,
} from "./getReturnLaneSlots";
import { getReturnLedgerBaseSlots } from "./getReturnLedgerSlots";
import {
  createReturnBaseSlot,
  getReturnDividerObstacle,
  getReturnSlotLineBands,
  RETURN_BRACKET_OBSTACLES,
  type ReturnBaseSlotSeed,
} from "./getReturnSlotHelpers";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockSlotLineBox } from "../../../primitives/getStockSlotLineBounds";
import type { Input } from "../ReferralReturnAcknowledgement.schema";

type ReturnSlotsOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
};

type HeaderObstacleContext = {
  input: Input;
  timeline: readonly ReturnFramePose[];
  metrics: ReturnThemeMetrics;
  firstPersonBands: readonly StockSlotLineBox[];
};

function _getHeaderBaseSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  const seeds: ReturnBaseSlotSeed[] = [
    {
      fieldPath: ["sceneLabel"],
      text: input.sceneLabel,
      x: 50,
      y: 38,
      width: 850,
      fontSize: 14,
      maxLines: 2,
      breakLongWords: true,
    },
    {
      fieldPath: ["services", "referring"],
      text: input.services.referring,
      x: 85,
      y: 95,
      width: 230,
      fontSize: 16,
      maxLines: 3,
      breakLongWords: true,
    },
    {
      fieldPath: ["services", "receiving"],
      text: input.services.receiving,
      x: 600,
      y: 95,
      width: 275,
      fontSize: 16,
      maxLines: 3,
      breakLongWords: true,
    },
  ];
  return seeds.map((seed) => {
    return createReturnBaseSlot(seed, theme);
  });
}

function _getServiceObstacles(
  context: Readonly<HeaderObstacleContext>,
  includeMovedPersonText: boolean,
): ReturnObstacle[] {
  const laneZeroDivider = getReturnDividerObstacle(
    162,
    context.input.showLedger,
  );
  const dynamicObstacles = context.timeline.flatMap((pose) => {
    const lanePose = pose.lanes[0];
    const deltaX = lanePose.x - 180;
    const motions: readonly ReturnMotionKind[] =
      lanePose.travel !== 0 ? ["travel"] : [];
    const personText: ReturnObstacle[] =
      includeMovedPersonText && deltaX > 0
        ? context.firstPersonBands.map((band) => {
            return {
              shape: "box",
              box: {
                xMin: band.xMin + deltaX,
                xMax: band.xMax + deltaX,
                yMin: band.yMin,
                yMax: band.yMax,
              },
              kind: "static",
              motions,
            };
          })
        : [];
    return [
      ...getReturnLaneDynamicObstacles(lanePose, context.metrics.personHalf),
      ...personText,
    ];
  });
  return [...RETURN_BRACKET_OBSTACLES, laneZeroDivider, ...dynamicObstacles];
}

function _getLedgerObstacles(input: Readonly<Input>): ReturnObstacle[] {
  const lastLaneY = 162 + (input.referrals.length - 1) * 58;
  return [getReturnDividerObstacle(lastLaneY, true)];
}

function _getSlotBandsById(
  slots: readonly WrappedTextSlot[],
): Map<string, StockSlotLineBox[]> {
  return new Map(
    slots.map((slot) => {
      return [slot.slotId, getReturnSlotLineBands(slot)];
    }),
  );
}

function _clearOneReturnSlot(
  slot: Readonly<WrappedTextSlot>,
  bandsById: ReadonlyMap<string, readonly StockSlotLineBox[]>,
  context: Readonly<ReturnLaneContext>,
  ledgerObstacles: readonly ReturnObstacle[],
): WrappedTextSlot {
  const [group, rawIndex, field] = slot.fieldPath;
  if (slot.slotId === "sceneLabel") {
    return clearReturnStaticSlot(slot, context.theme, RETURN_BRACKET_OBSTACLES);
  }
  if (group === "services") {
    const headerContext: HeaderObstacleContext = {
      input: context.input,
      timeline: context.timeline,
      metrics: context.metrics,
      firstPersonBands: bandsById.get("referrals.0.personLabel") ?? [],
    };
    return clearReturnStaticSlot(
      slot,
      context.theme,
      _getServiceObstacles(headerContext, slot.slotId === "services.receiving"),
    );
  }
  if (group === "referrals" && typeof rawIndex === "number") {
    if (field === "personLabel") {
      const captionBands =
        bandsById.get(`referrals.${rawIndex}.stateCaption`) ?? [];
      const receivingBands =
        rawIndex === 0 ? (bandsById.get("services.receiving") ?? []) : [];
      return clearReturnPersonSlot(
        slot,
        rawIndex,
        [...captionBands, ...receivingBands],
        context,
      );
    }
    const personBands =
      bandsById.get(`referrals.${rawIndex}.personLabel`) ?? [];
    return clearReturnStateCaptionSlot(slot, rawIndex, personBands, context);
  }
  return clearReturnStaticSlot(slot, context.theme, ledgerObstacles);
}

/**
 * Declares every painted text slot in `referral-return-acknowledgement` from
 * authored input and resolved theme tokens without React or motion hooks.
 */
export function getReferralReturnAcknowledgementTextSlots({
  input,
  theme,
}: Readonly<ReturnSlotsOptions>): TextSlot[] {
  const metrics = getReturnThemeMetrics(theme);
  const timeline = getReturnTimelineFromTheme(input, theme);
  const context: ReturnLaneContext = { input, theme, metrics, timeline };
  const baseSlots = [
    ..._getHeaderBaseSlots(input, theme),
    ...getReturnLaneBaseSlots(context),
    ...getReturnLedgerBaseSlots(input, theme),
  ];
  const bandsById = _getSlotBandsById(baseSlots);
  const ledgerObstacles = _getLedgerObstacles(input);
  return withStockTextClearance(
    baseSlots,
    getReturnClearanceRelations(input),
  ).map((slot) => {
    return _clearOneReturnSlot(
      slot as WrappedTextSlot,
      bandsById,
      context,
      ledgerObstacles,
    );
  });
}
