import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import {
  STOCK_TEXT_CANVAS,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  createConsentNeighbor,
  getConsentSlotDiagnostic,
  getConsentThemeMetrics,
  getConsentTimelineFromTheme,
} from "../ReferralConsentWithdrawalTextGeometry";
import {
  clearConsentObstacleBands,
  doesConsentCategoryContribute,
  doesConsentMotionStrictlyTighten,
  type ConsentObstacle,
} from "./clearConsentObstacleBands";
import { getConsentClearanceRelations } from "./getConsentClearanceRelations";
import {
  clearConsentContactSlot,
  getConsentContactBaseSlots,
  type ConsentContactContext,
} from "./getConsentContactSlots";
import {
  clearConsentHistoryRecordSlot,
  clearConsentPermissionSlot,
  getConsentHistoryBaseSlots,
  getConsentPermissionBaseSlots,
} from "./getConsentPermissionAndHistorySlots";
import {
  getConsentPermissionForegroundObstacles,
  getConsentSceneObstacles,
} from "./getConsentSceneObstacles";
import {
  createConsentBaseSlot,
  getConsentSlotLineBands,
  isBlankConsentSlot,
} from "./getConsentSlotHelpers";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ReferralConsentWithdrawal.schema";

type ConsentSlotsOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
};

function _getTopBaseSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  return [
    createConsentBaseSlot(
      {
        fieldPath: ["labels", "example"],
        text: input.labels.example,
        x: 48,
        y: 38,
        width: 864,
        fontSize: 18,
        maxLines: 1,
      },
      theme,
    ),
    createConsentBaseSlot(
      {
        fieldPath: ["people", "participant"],
        text: input.people.participant,
        x: 48,
        y: 80,
        width: 300,
        fontSize: 14,
        maxLines: 3,
      },
      theme,
    ),
    createConsentBaseSlot(
      {
        fieldPath: ["people", "worker"],
        text: input.people.worker,
        x: 610,
        y: 80,
        width: 300,
        fontSize: 14,
        maxLines: 3,
      },
      theme,
    ),
  ];
}

function _getFreeSlotDiagnostic(
  slot: Readonly<WrappedTextSlot>,
  theme: ResolvedVideoTheme,
  obstacles: readonly ConsentObstacle[],
  baseRect: Readonly<StockTextRectangle>,
  allRect: Readonly<StockTextRectangle>,
): ReturnType<typeof getConsentSlotDiagnostic> {
  const bands = getConsentSlotLineBands(slot);
  const boxRect = clearConsentObstacleBands(
    bands,
    baseRect,
    obstacles.filter((item) => {
      return item.kind === "box";
    }),
  );
  const shapeRect = clearConsentObstacleBands(
    bands,
    baseRect,
    obstacles.filter((item) => {
      return item.kind === "shape";
    }),
  );
  const withoutMotion = clearConsentObstacleBands(
    bands,
    baseRect,
    obstacles.filter((item) => {
      return item.motions.length === 0;
    }),
  );
  const hasMotion = doesConsentMotionStrictlyTighten(withoutMotion, allRect);
  return getConsentSlotDiagnostic({
    theme,
    boxNeighbor: doesConsentCategoryContribute(baseRect, allRect, boxRect)
      ? createConsentNeighbor(slot.slotId, "sketch.box")
      : undefined,
    shapeNeighbor: doesConsentCategoryContribute(baseRect, allRect, shapeRect)
      ? createConsentNeighbor(slot.slotId, "sketch.shape")
      : undefined,
    motionKinds: hasMotion ? ["entrance"] : [],
    motionNeighbor: hasMotion
      ? createConsentNeighbor(slot.slotId, "motion.entrance.easing")
      : undefined,
  });
}

function _clearConsentFreeSlot(
  slot: Readonly<WrappedTextSlot>,
  theme: ResolvedVideoTheme,
  obstacles: readonly ConsentObstacle[],
): WrappedTextSlot {
  const baseRect = slot.availableBounds ?? STOCK_TEXT_CANVAS;
  if (isBlankConsentSlot(slot)) {
    return {
      ...slot,
      availableBounds: getIntersectedStockBounds(baseRect, baseRect),
    };
  }
  const bands = getConsentSlotLineBands(slot);
  const allRect = clearConsentObstacleBands(bands, baseRect, obstacles);
  const diagnostic = _getFreeSlotDiagnostic(
    slot,
    theme,
    obstacles,
    baseRect,
    allRect,
  );
  return {
    ...slot,
    availableBounds: getIntersectedStockBounds(allRect, allRect),
    ...(diagnostic ?? {}),
  };
}

function _clearOneConsentSlot(
  slot: Readonly<WrappedTextSlot>,
  context: Readonly<ConsentContactContext>,
  sceneObstacles: readonly ConsentObstacle[],
  permissionForegroundObstacles: readonly ConsentObstacle[],
): WrappedTextSlot {
  const [group, rawIndex] = slot.fieldPath;
  if (group === "permissions" && typeof rawIndex === "number") {
    return clearConsentPermissionSlot(
      slot,
      rawIndex,
      permissionForegroundObstacles,
      context,
    );
  }
  if (group === "plannedContacts" && typeof rawIndex === "number") {
    return clearConsentContactSlot(slot, rawIndex, context);
  }
  if (group === "priorRecords" && typeof rawIndex === "number") {
    return clearConsentHistoryRecordSlot(slot, rawIndex, context);
  }
  return _clearConsentFreeSlot(slot, context.theme, sceneObstacles);
}

/**
 * Declares every painted text slot in `referral-consent-withdrawal` from
 * authored input and resolved theme tokens without importing React or motion.
 */
export function getReferralConsentWithdrawalTextSlots({
  input,
  theme,
}: Readonly<ConsentSlotsOptions>): TextSlot[] {
  const metrics = getConsentThemeMetrics(theme);
  const timeline = getConsentTimelineFromTheme(input, theme);
  const context: ConsentContactContext = { input, theme, metrics, timeline };
  const baseSlots = [
    ..._getTopBaseSlots(input, theme),
    ...getConsentPermissionBaseSlots(context),
    ...getConsentContactBaseSlots(context),
    ...getConsentHistoryBaseSlots(context),
  ];
  const sceneObstacles = getConsentSceneObstacles(input, timeline, metrics);
  const permissionForegroundObstacles = getConsentPermissionForegroundObstacles(
    input,
    timeline,
    metrics,
  );
  return withStockTextClearance(
    baseSlots,
    getConsentClearanceRelations(input),
  ).map((slot) => {
    return _clearOneConsentSlot(
      slot as WrappedTextSlot,
      context,
      sceneObstacles,
      permissionForegroundObstacles,
    );
  });
}
