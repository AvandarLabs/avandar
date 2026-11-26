import {
  CONSENT_UNIT_HALF_STROKE,
  type ConsentFramePose,
  type ConsentThemeMetrics,
} from "../ReferralConsentWithdrawalTextGeometry";
import {
  createConsentRoundSegmentObstacles,
  getConsentPolylinePolygons,
} from "./getConsentPolylinePolygons";
import {
  getPhoneHandsetObstacle,
  shiftConsentObstacle,
} from "./getConsentSlotHelpers";
import type { Input } from "../ReferralConsentWithdrawal.schema";
import type { ConsentObstacle } from "./clearConsentObstacleBands";

function _createBox(
  xMin: number,
  xMax: number,
  yMin: number,
  yMax: number,
  kind: "box" | "shape" | "static",
): ConsentObstacle {
  return { shape: "box", box: { xMin, xMax, yMin, yMax }, kind, motions: [] };
}

function _getStaticPeopleAndDeskObstacles(
  metrics: Readonly<ConsentThemeMetrics>,
): ConsentObstacle[] {
  const { personHalf, emphasisHalf, phoneHandsetHalf } = metrics;
  return [
    _createBox(
      190 - personHalf,
      210 + personHalf,
      129 - personHalf,
      175 + personHalf,
      "static",
    ),
    _createBox(
      750 - personHalf,
      779 + personHalf,
      129 - personHalf,
      175 + personHalf,
      "static",
    ),
    _createBox(390, 910, 175 - emphasisHalf, 175 + emphasisHalf, "shape"),
    _createBox(410 - emphasisHalf, 410 + emphasisHalf, 175, 480, "shape"),
    _createBox(900 - emphasisHalf, 900 + emphasisHalf, 175, 480, "shape"),
    _createBox(
      850 - CONSENT_UNIT_HALF_STROKE,
      898 + CONSENT_UNIT_HALF_STROKE,
      135 - CONSENT_UNIT_HALF_STROKE,
      163 + CONSENT_UNIT_HALF_STROKE,
      "box",
    ),
    getPhoneHandsetObstacle(phoneHandsetHalf),
  ];
}

function _getWithdrawnIdSet(input: Readonly<Input>): ReadonlySet<string> {
  return new Set(
    input.permissions
      .filter((permission) => {
        return permission.withdrawn;
      })
      .map((permission) => {
        return permission.id;
      }),
  );
}

function _getTrayObstacles(
  trayTop: number,
  emphasisHalf: number,
): ConsentObstacle[] {
  return getConsentPolylinePolygons({
    points: [
      { x: 550, y: trayTop },
      { x: 550, y: trayTop + 16 },
      { x: 916, y: trayTop + 16 },
      { x: 916, y: trayTop + 3 },
    ],
    halfStroke: emphasisHalf,
    kind: "shape",
    motions: [],
  });
}

function _getStaticTrayObstacles(
  input: Readonly<Input>,
  emphasisHalf: number,
): ConsentObstacle[] {
  const withdrawnSet = _getWithdrawnIdSet(input);
  return input.plannedContacts.flatMap((contact, index) => {
    if (!withdrawnSet.has(contact.permissionId)) {
      return [];
    }
    return _getTrayObstacles(281 + index * 102, emphasisHalf);
  });
}

function _getHistoryBoxObstacles(input: Readonly<Input>): ConsentObstacle[] {
  return input.priorRecords.map((_record, index) => {
    const top = 524 + index * 38;
    return _createBox(
      48 - CONSENT_UNIT_HALF_STROKE,
      912 + CONSENT_UNIT_HALF_STROKE,
      top - CONSENT_UNIT_HALF_STROKE,
      top + 34 + CONSENT_UNIT_HALF_STROKE,
      "box",
    );
  });
}

function _getStaticSlipObstacles(input: Readonly<Input>): ConsentObstacle[] {
  return input.permissions.map((_permission, index) => {
    const top = 190 + index * 102;
    return _createBox(
      48 - CONSENT_UNIT_HALF_STROKE,
      508 + CONSENT_UNIT_HALF_STROKE,
      top - CONSENT_UNIT_HALF_STROKE,
      top + 96 + CONSENT_UNIT_HALF_STROKE,
      "box",
    );
  });
}

function _getContactPoseObstacles(
  contact: Readonly<ConsentFramePose["contacts"][number]>,
  heavyHalf: number,
): ConsentObstacle[] {
  const card: ConsentObstacle = {
    shape: "box",
    box: {
      xMin: contact.x - CONSENT_UNIT_HALF_STROKE,
      xMax: contact.x + 350 + CONSENT_UNIT_HALF_STROKE,
      yMin: contact.y - CONSENT_UNIT_HALF_STROKE,
      yMax: contact.y + 100 + CONSENT_UNIT_HALF_STROKE,
    },
    kind: "box",
    motions: contact.progress !== 0 ? ["entrance"] : [],
  };
  const workerHand = contact.hand
    ? createConsentRoundSegmentObstacles(contact.hand, heavyHalf, "shape")
    : [];
  return [card, ...workerHand];
}

function _getDynamicSceneObstacles(
  timeline: readonly ConsentFramePose[],
  metrics: Readonly<ConsentThemeMetrics>,
): ConsentObstacle[] {
  return timeline.flatMap((pose) => {
    const turnHand = pose.turningHand
      ? createConsentRoundSegmentObstacles(
          pose.turningHand,
          metrics.heavyHalf,
          "shape",
        )
      : [];
    const contacts = pose.contacts.flatMap((contact) => {
      return _getContactPoseObstacles(contact, metrics.heavyHalf);
    });
    return [...turnHand, ...contacts];
  });
}

function _getLaterContactItemObstacles(
  laterIndex: number,
  later: Readonly<ConsentFramePose["contacts"][number]>,
  withdrawnSet: ReadonlySet<string>,
  input: Readonly<Input>,
  metrics: Readonly<ConsentThemeMetrics>,
): ConsentObstacle[] {
  const cardBox: ConsentObstacle = {
    shape: "box",
    box: {
      xMin: later.x - CONSENT_UNIT_HALF_STROKE,
      xMax: later.x + 350 + CONSENT_UNIT_HALF_STROKE,
      yMin: later.y - CONSENT_UNIT_HALF_STROKE,
      yMax: later.y + 100 + CONSENT_UNIT_HALF_STROKE,
    },
    kind: "box",
    motions: later.progress !== 0 ? ["entrance"] : [],
  };
  const hasTray = withdrawnSet.has(
    input.plannedContacts[laterIndex].permissionId,
  );
  const trays = hasTray
    ? _getTrayObstacles(281 + laterIndex * 102, metrics.emphasisHalf)
    : [];
  const hands = later.hand
    ? createConsentRoundSegmentObstacles(later.hand, metrics.heavyHalf, "shape")
    : [];
  return [cardBox, ...trays, ...hands];
}

/** Returns all static and frame-sampled scene obstacles for free slots. */
export function getConsentSceneObstacles(
  input: Readonly<Input>,
  timeline: readonly ConsentFramePose[],
  metrics: Readonly<ConsentThemeMetrics>,
): ConsentObstacle[] {
  return [
    ..._getStaticPeopleAndDeskObstacles(metrics),
    ..._getStaticSlipObstacles(input),
    ..._getHistoryBoxObstacles(input),
    ..._getStaticTrayObstacles(input, metrics.emphasisHalf),
    ..._getDynamicSceneObstacles(timeline, metrics),
  ];
}

/** Returns foreground contact and history obstacles for permission slots. */
export function getConsentPermissionForegroundObstacles(
  input: Readonly<Input>,
  timeline: readonly ConsentFramePose[],
  metrics: Readonly<ConsentThemeMetrics>,
): ConsentObstacle[] {
  const contacts = timeline.flatMap((pose) => {
    return pose.contacts.flatMap((contact) => {
      return _getContactPoseObstacles(contact, metrics.heavyHalf);
    });
  });
  return [
    ..._getHistoryBoxObstacles(input),
    ..._getStaticTrayObstacles(input, metrics.emphasisHalf),
    ...contacts,
  ];
}

/** Returns shifted foreground obstacles across all poses for one contact. */
export function getConsentContactObstaclesAcrossPoses(
  contactIndex: number,
  input: Readonly<Input>,
  timeline: readonly ConsentFramePose[],
  metrics: Readonly<ConsentThemeMetrics>,
): ConsentObstacle[] {
  const restY = 194 + contactIndex * 102;
  const withdrawnSet = _getWithdrawnIdSet(input);
  const historyBoxes = _getHistoryBoxObstacles(input);
  return timeline.flatMap((pose) => {
    const contactPose = pose.contacts[contactIndex];
    const deltaX = contactPose.x - 520;
    const deltaY = contactPose.y - restY;
    const laterItems = pose.contacts
      .slice(contactIndex + 1)
      .flatMap((later, offset) => {
        return _getLaterContactItemObstacles(
          contactIndex + 1 + offset,
          later,
          withdrawnSet,
          input,
          metrics,
        );
      });
    return [...laterItems, ...historyBoxes].map((obstacle) => {
      return shiftConsentObstacle(obstacle, deltaX, deltaY);
    });
  });
}
