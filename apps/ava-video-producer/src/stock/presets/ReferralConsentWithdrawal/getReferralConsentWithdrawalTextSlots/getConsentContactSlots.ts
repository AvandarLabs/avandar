import {
  getBoundsClearedOfObstacles,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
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
  consentRectangleToEdges,
  createConsentBaseSlot,
  getConsentSlotLineBands,
  getConsentSlotMaxInset,
  getStrokedSegmentObstacleForBand,
  type ConsentBaseSlotSeed,
} from "./getConsentSlotHelpers";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockSlotLineBox } from "../../../primitives/getStockSlotLineBounds";
import type { Input } from "../ReferralConsentWithdrawal.schema";

type ConsentContactContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  metrics: ConsentThemeMetrics;
  timeline: readonly ConsentFramePose[];
};

function _shiftObstacle(
  obstacle: Readonly<StockObstacleBox>,
  deltaX: number,
  deltaY: number,
): StockObstacleBox {
  return {
    xMin: obstacle.xMin - deltaX,
    xMax: obstacle.xMax - deltaX,
    yMin: obstacle.yMin - deltaY,
    yMax: obstacle.yMax - deltaY,
  };
}

function _getLaterContactObstacles(
  contactIndex: number,
  pose: Readonly<ConsentFramePose>,
  context: Readonly<ConsentContactContext>,
  liveBands: readonly StockSlotLineBox[],
): StockObstacleBox[] {
  const { emphasisHalf, heavyHalf } = context.metrics;
  return pose.contacts.slice(contactIndex + 1).flatMap((later, offset) => {
    const laterIndex = contactIndex + 1 + offset;
    const cardBox: StockObstacleBox = {
      xMin: later.x - CONSENT_UNIT_HALF_STROKE,
      xMax: later.x + 350 + CONSENT_UNIT_HALF_STROKE,
      yMin: later.y - CONSENT_UNIT_HALF_STROKE,
      yMax: later.y + 100 + CONSENT_UNIT_HALF_STROKE,
    };
    const trayTop = 281 + laterIndex * 102;
    const trayBox: StockObstacleBox = {
      xMin: 550 - emphasisHalf,
      xMax: 916 + emphasisHalf,
      yMin: trayTop,
      yMax: trayTop + 16 + emphasisHalf,
    };
    const laterHand = later.hand;
    const handBoxes = laterHand
      ? liveBands.flatMap((band) => {
          const clipped = getStrokedSegmentObstacleForBand(
            laterHand,
            heavyHalf,
            band,
          );
          return clipped ? [clipped] : [];
        })
      : [];
    const hasTray = context.input.permissions.some((permission) => {
      return (
        permission.id ===
          context.input.plannedContacts[laterIndex].permissionId &&
        permission.withdrawn
      );
    });
    return hasTray ? [cardBox, trayBox, ...handBoxes] : [cardBox, ...handBoxes];
  });
}

function _getHistoryObstacles(input: Readonly<Input>): StockObstacleBox[] {
  return input.priorRecords.map((_record, index) => {
    const top = 524 + index * 38;
    return {
      xMin: 48 - CONSENT_UNIT_HALF_STROKE,
      xMax: 912 + CONSENT_UNIT_HALF_STROKE,
      yMin: top - CONSENT_UNIT_HALF_STROKE,
      yMax: top + 34 + CONSENT_UNIT_HALF_STROKE,
    };
  });
}

function _getContactBoundsForAllPoses(
  slot: WrappedTextSlot,
  contactIndex: number,
  context: Readonly<ConsentContactContext>,
): StockTextRectangle {
  const restX = 520;
  const restY = 194 + contactIndex * 102;
  const inset = getConsentSlotMaxInset(slot, {
    width: 350,
    height: 100,
    radius: context.metrics.contactRadius,
    stroke: CONSENT_UNIT_HALF_STROKE,
    top: restY,
  });
  const cardInner: StockTextRectangle = {
    x: restX + CONSENT_UNIT_HALF_STROKE + inset,
    y: restY + CONSENT_UNIT_HALF_STROKE,
    width: Math.max(0.01, 350 - 2 * (CONSENT_UNIT_HALF_STROKE + inset)),
    height: Math.max(0.01, 100 - 2 * CONSENT_UNIT_HALF_STROKE),
  };
  const restBands = getConsentSlotLineBands(slot);
  const historyBoxes = _getHistoryObstacles(context.input);
  return context.timeline.reduce<StockTextRectangle>((bounds, pose) => {
    const contactPose = pose.contacts[contactIndex];
    const deltaX = contactPose.x - restX;
    const deltaY = contactPose.y - restY;
    const shiftedCanvas: StockTextRectangle = {
      x: STOCK_TEXT_CANVAS.x - deltaX,
      y: STOCK_TEXT_CANVAS.y - deltaY,
      width: STOCK_TEXT_CANVAS.width,
      height: STOCK_TEXT_CANVAS.height,
    };
    const liveBands = restBands.map((band) => {
      return {
        xMin: band.xMin + deltaX,
        xMax: band.xMax + deltaX,
        yMin: band.yMin + deltaY,
        yMax: band.yMax + deltaY,
      };
    });
    const obstacles = [
      ..._getLaterContactObstacles(contactIndex, pose, context, liveBands),
      ...historyBoxes,
    ].map((box) => {
      return _shiftObstacle(box, deltaX, deltaY);
    });
    const poseBounds = getBoundsClearedOfObstacles({
      bands: restBands,
      initial: consentRectangleToEdges(
        getIntersectedStockBounds(cardInner, shiftedCanvas),
      ),
      obstacles,
    });
    return getIntersectedStockBounds(bounds, poseBounds);
  }, cardInner);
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

function _createContactSlot(
  seed: Readonly<ConsentBaseSlotSeed>,
  contactIndex: number,
  hasLaterAffectedContact: boolean,
  context: Readonly<ConsentContactContext>,
): WrappedTextSlot {
  const diagnostic = getConsentSlotDiagnostic({
    theme: context.theme,
    boxNeighbor: createConsentNeighbor(
      `plannedContacts.${contactIndex}.card`,
      "sketch.box",
    ),
    shapeNeighbor: hasLaterAffectedContact
      ? createConsentNeighbor(
          `plannedContacts.${contactIndex}.foregroundHandling`,
          "sketch.shape",
        )
      : undefined,
    motionNeighbor: createConsentNeighbor(
      `plannedContacts.${contactIndex}.move`,
      "motion.entrance.easing",
    ),
  });
  const base = createConsentBaseSlot(seed, context.theme, diagnostic);
  return {
    ...base,
    availableBounds: _getContactBoundsForAllPoses(base, contactIndex, context),
  };
}

/** Declares label and status slots for every prepared or held contact card. */
export function getConsentContactSlots(
  context: Readonly<ConsentContactContext>,
): WrappedTextSlot[] {
  return context.input.plannedContacts.flatMap((contact, index) => {
    const restY = 194 + index * 102;
    const statusTexts = _getContactStatusTexts(index, context);
    const hasLaterAffected = context.input.plannedContacts
      .slice(index + 1)
      .some((later) => {
        return Boolean(
          context.input.permissions.find((permission) => {
            return permission.id === later.permissionId;
          })?.withdrawn,
        );
      });
    return [
      _createContactSlot(
        {
          fieldPath: ["plannedContacts", index, "label"],
          text: contact.label,
          x: 530,
          y: restY + 16,
          width: 330,
          fontSize: 12,
          maxLines: 3,
        },
        index,
        hasLaterAffected,
        context,
      ),
      _createContactSlot(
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
        index,
        hasLaterAffected,
        context,
      ),
    ];
  });
}
