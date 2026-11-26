import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { STOCK_TEXT_CANVAS } from "../../../primitives/stockTextSlots";
import {
  CONSENT_UNIT_HALF_STROKE,
  createConsentNeighbor,
  getConsentSlotDiagnostic,
  type ConsentFramePose,
  type ConsentThemeMetrics,
} from "../ReferralConsentWithdrawalTextGeometry";
import {
  clearConsentObstacleBands,
  doesConsentCategoryContribute,
  doesConsentMotionStrictlyTighten,
  type ConsentObstacle,
} from "./clearConsentObstacleBands";
import { getConsentContactObstaclesAcrossPoses } from "./getConsentSceneObstacles";
import {
  createConsentBaseSlot,
  getConsentSlotLineBands,
  getConsentSlotMaxInset,
  isBlankConsentSlot,
} from "./getConsentSlotHelpers";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockSlotLineBox } from "../../../primitives/getStockSlotLineBounds";
import type { Input } from "../ReferralConsentWithdrawal.schema";

/** Shared context for Referral Consent Withdrawal contact slot clearing. */
export type ConsentContactContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  metrics: ConsentThemeMetrics;
  timeline: readonly ConsentFramePose[];
};

type ContactDiagnosticInput = Readonly<{
  contactIndex: number;
  poseCanvasBase: StockTextRectangle;
  allRect: StockTextRectangle;
  cardInner: StockTextRectangle;
  bands: readonly StockSlotLineBox[];
  obstacles: readonly ConsentObstacle[];
  context: ConsentContactContext;
}>;

function _getContactPoseCanvasBase(
  baseRect: Readonly<StockTextRectangle>,
  contactIndex: number,
  timeline: readonly ConsentFramePose[],
): StockTextRectangle {
  const restY = 194 + contactIndex * 102;
  return timeline.reduce<StockTextRectangle>((bounds, pose) => {
    const contactPose = pose.contacts[contactIndex];
    return getIntersectedStockBounds(bounds, {
      x: STOCK_TEXT_CANVAS.x - (contactPose.x - 520),
      y: STOCK_TEXT_CANVAS.y - (contactPose.y - restY),
      width: STOCK_TEXT_CANVAS.width,
      height: STOCK_TEXT_CANVAS.height,
    });
  }, baseRect);
}

function _getCardInnerRect(
  slot: Readonly<WrappedTextSlot>,
  contactIndex: number,
  metrics: Readonly<ConsentThemeMetrics>,
): StockTextRectangle {
  const restY = 194 + contactIndex * 102;
  const inset = getConsentSlotMaxInset(slot, {
    width: 350,
    height: 100,
    radius: metrics.contactRadius,
    stroke: CONSENT_UNIT_HALF_STROKE,
    top: restY,
  });
  return {
    x: 520 + CONSENT_UNIT_HALF_STROKE + inset,
    y: restY + CONSENT_UNIT_HALF_STROKE,
    width: Math.max(0.01, 350 - 2 * (CONSENT_UNIT_HALF_STROKE + inset)),
    height: Math.max(0.01, 100 - 2 * CONSENT_UNIT_HALF_STROKE),
  };
}

function _getContactStatusTexts(
  contactIndex: number,
  context: Readonly<ConsentContactContext>,
): string[] {
  const contact = context.input.plannedContacts[contactIndex];
  const permissionIndex = context.input.permissions.findIndex((permission) => {
    return permission.id === contact.permissionId;
  });
  const seen = context.timeline.map((pose) => {
    const permissionTurn = pose.permissionTurns[permissionIndex] ?? 0;
    const contactPose = pose.contacts[contactIndex];
    return permissionTurn > 0.5
      ? contactPose.isHeld
        ? context.input.labels.held
        : context.input.labels.withdrawn
      : context.input.labels.permitted;
  });
  return [...new Set(seen)];
}

function _hasContactMotionContribution(input: ContactDiagnosticInput): boolean {
  const ownMoves = input.context.timeline.some((pose) => {
    return pose.contacts[input.contactIndex].progress !== 0;
  });
  if (ownMoves) {
    return true;
  }
  const withoutMotion = getIntersectedStockBounds(
    clearConsentObstacleBands(
      input.bands,
      input.poseCanvasBase,
      input.obstacles.filter((item) => {
        return item.motions.length === 0;
      }),
    ),
    input.cardInner,
  );
  return doesConsentMotionStrictlyTighten(withoutMotion, input.allRect);
}

function _getContactCategoryRect(
  input: ContactDiagnosticInput,
  kind: "box" | "shape",
): StockTextRectangle {
  const filtered = input.obstacles.filter((item) => {
    return item.kind === kind;
  });
  const cleared = clearConsentObstacleBands(
    input.bands,
    input.poseCanvasBase,
    filtered,
  );
  return kind === "box"
    ? getIntersectedStockBounds(cleared, input.cardInner)
    : cleared;
}

function _getContactDiagnostic(
  input: ContactDiagnosticInput,
): ReturnType<typeof getConsentSlotDiagnostic> {
  const { contactIndex, poseCanvasBase, allRect } = input;
  const boxRect = _getContactCategoryRect(input, "box");
  const shapeRect = _getContactCategoryRect(input, "shape");
  const hasMotion = _hasContactMotionContribution(input);
  const boxHits = doesConsentCategoryContribute(
    poseCanvasBase,
    allRect,
    boxRect,
  );
  const shapeHits = doesConsentCategoryContribute(
    poseCanvasBase,
    allRect,
    shapeRect,
  );
  return getConsentSlotDiagnostic({
    theme: input.context.theme,
    boxNeighbor: boxHits
      ? createConsentNeighbor(
          `plannedContacts.${contactIndex}.card`,
          "sketch.box",
        )
      : undefined,
    shapeNeighbor: shapeHits
      ? createConsentNeighbor(
          `plannedContacts.${contactIndex}.foregroundHandling`,
          "sketch.shape",
        )
      : undefined,
    motionKinds: hasMotion ? ["entrance"] : [],
    motionNeighbor: hasMotion
      ? createConsentNeighbor(
          `plannedContacts.${contactIndex}.move`,
          "motion.entrance.easing",
        )
      : undefined,
  });
}

/** Declares un-cleared base label and status slots for every contact card. */
export function getConsentContactBaseSlots(
  context: Readonly<ConsentContactContext>,
): WrappedTextSlot[] {
  return context.input.plannedContacts.flatMap((contact, index) => {
    const restY = 194 + index * 102;
    const statusTexts = _getContactStatusTexts(index, context);
    return [
      createConsentBaseSlot(
        {
          fieldPath: ["plannedContacts", index, "label"],
          text: contact.label,
          x: 530,
          y: restY + 16,
          width: 330,
          fontSize: 12,
          maxLines: 3,
        },
        context.theme,
      ),
      createConsentBaseSlot(
        {
          fieldPath: ["plannedContacts", index, "status"],
          text: statusTexts[0],
          envelopeTexts: statusTexts.length > 1 ? statusTexts : undefined,
          x: 530,
          y: restY + 64,
          width: 330,
          fontSize: 12,
          maxLines: 3,
        },
        context.theme,
      ),
    ];
  });
}

/** Clears one contact slot post-clearance with differential attribution. */
export function clearConsentContactSlot(
  slot: Readonly<WrappedTextSlot>,
  contactIndex: number,
  context: Readonly<ConsentContactContext>,
): WrappedTextSlot {
  const poseCanvasBase = _getContactPoseCanvasBase(
    slot.availableBounds ?? STOCK_TEXT_CANVAS,
    contactIndex,
    context.timeline,
  );
  if (isBlankConsentSlot(slot)) {
    const clamped = getIntersectedStockBounds(poseCanvasBase, poseCanvasBase);
    return { ...slot, availableBounds: clamped };
  }
  const bands = getConsentSlotLineBands(slot);
  const obstacles = getConsentContactObstaclesAcrossPoses(
    contactIndex,
    context.input,
    context.timeline,
    context.metrics,
  );
  const cardInner = _getCardInnerRect(slot, contactIndex, context.metrics);
  const allRect = getIntersectedStockBounds(
    clearConsentObstacleBands(bands, poseCanvasBase, obstacles),
    cardInner,
  );
  const diagnostic = _getContactDiagnostic({
    contactIndex,
    poseCanvasBase,
    allRect,
    cardInner,
    bands,
    obstacles,
    context,
  });
  return {
    ...slot,
    availableBounds: getIntersectedStockBounds(allRect, allRect),
    ...(diagnostic ?? {}),
  };
}
