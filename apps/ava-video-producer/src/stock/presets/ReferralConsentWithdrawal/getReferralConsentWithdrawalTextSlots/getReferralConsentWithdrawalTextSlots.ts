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
  CONSENT_UNIT_HALF_STROKE,
  createConsentNeighbor,
  getConsentSlotDiagnostic,
  getConsentThemeMetrics,
  getConsentTimelineFromTheme,
  type ConsentThemeMetrics,
} from "../ReferralConsentWithdrawalTextGeometry";
import { getConsentClearanceRelations } from "./getConsentClearanceRelations";
import { getConsentContactSlots } from "./getConsentContactSlots";
import {
  getConsentHistorySlots,
  getConsentPermissionSlots,
} from "./getConsentPermissionAndHistorySlots";
import {
  consentRectangleToEdges,
  createConsentBaseSlot,
  getConsentSlotLineBands,
  getPhoneHandsetObstacle,
} from "./getConsentSlotHelpers";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ReferralConsentWithdrawal.schema";

type ConsentSlotsOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
};

function _getParticipantObstacles(
  metrics: Readonly<ConsentThemeMetrics>,
): StockObstacleBox[] {
  const { personHalf, heavyHalf } = metrics;
  return [
    {
      xMin: 190 - personHalf,
      xMax: 210 + personHalf,
      yMin: 129 - personHalf,
      yMax: 175 + personHalf,
    },
    {
      xMin: 200 - heavyHalf,
      xMax: 200 + heavyHalf,
      yMin: 150 - heavyHalf,
      yMax: 150 + heavyHalf,
    },
    {
      xMin: 48 - CONSENT_UNIT_HALF_STROKE,
      xMax: 508 + CONSENT_UNIT_HALF_STROKE,
      yMin: 190 - CONSENT_UNIT_HALF_STROKE,
      yMax: 286 + CONSENT_UNIT_HALF_STROKE,
    },
  ];
}

function _getWorkerObstacles(
  metrics: Readonly<ConsentThemeMetrics>,
): StockObstacleBox[] {
  const { personHalf, emphasisHalf, heavyHalf, phoneHandsetHalf } = metrics;
  return [
    {
      xMin: 750 - personHalf,
      xMax: 779 + personHalf,
      yMin: 129 - personHalf,
      yMax: 175 + personHalf,
    },
    {
      xMin: 760 - heavyHalf,
      xMax: 760 + heavyHalf,
      yMin: 150 - heavyHalf,
      yMax: 150 + heavyHalf,
    },
    {
      xMin: 390,
      xMax: 910,
      yMin: 175 - emphasisHalf,
      yMax: 175 + emphasisHalf,
    },
    {
      xMin: 850 - CONSENT_UNIT_HALF_STROKE,
      xMax: 898 + CONSENT_UNIT_HALF_STROKE,
      yMin: 135 - CONSENT_UNIT_HALF_STROKE,
      yMax: 163 + CONSENT_UNIT_HALF_STROKE,
    },
    getPhoneHandsetObstacle(phoneHandsetHalf),
  ];
}

function _createParticipantSlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  metrics: Readonly<ConsentThemeMetrics>,
): WrappedTextSlot {
  const base = createConsentBaseSlot(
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
    getConsentSlotDiagnostic({
      theme,
      boxNeighbor: createConsentNeighbor("permissions.0.slip", "sketch.box"),
      shapeNeighbor: createConsentNeighbor(
        "consentTurningHand",
        "sketch.shape",
      ),
    }),
  );
  return {
    ...base,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getConsentSlotLineBands(base),
      initial: consentRectangleToEdges(STOCK_TEXT_CANVAS),
      obstacles: _getParticipantObstacles(metrics),
    }),
  };
}

function _createWorkerSlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  metrics: Readonly<ConsentThemeMetrics>,
): WrappedTextSlot {
  const base = createConsentBaseSlot(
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
    getConsentSlotDiagnostic({
      theme,
      boxNeighbor: createConsentNeighbor("consentDesk.phone", "sketch.box"),
      shapeNeighbor: createConsentNeighbor(
        "consentDesk.handset",
        "sketch.shape",
      ),
    }),
  );
  return {
    ...base,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getConsentSlotLineBands(base),
      initial: consentRectangleToEdges(STOCK_TEXT_CANVAS),
      obstacles: _getWorkerObstacles(metrics),
    }),
  };
}

function _getTopSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  metrics: Readonly<ConsentThemeMetrics>,
): WrappedTextSlot[] {
  const example = createConsentBaseSlot(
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
    undefined,
  );
  return [
    example,
    _createParticipantSlot(input, theme, metrics),
    _createWorkerSlot(input, theme, metrics),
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
 * Declares every painted text slot in `referral-consent-withdrawal` from
 * authored input and resolved theme tokens without importing React or motion.
 */
export function getReferralConsentWithdrawalTextSlots({
  input,
  theme,
}: Readonly<ConsentSlotsOptions>): TextSlot[] {
  const metrics = getConsentThemeMetrics(theme);
  const timeline = getConsentTimelineFromTheme(input, theme);
  const context = { input, theme, metrics, timeline };
  const rawSlots = [
    ..._getTopSlots(input, theme, metrics),
    ...getConsentPermissionSlots(context),
    ...getConsentContactSlots(context),
    ...getConsentHistorySlots(context),
  ];
  return withStockTextClearance(
    rawSlots,
    getConsentClearanceRelations(input),
  ).map(_clampClearedSlot);
}
