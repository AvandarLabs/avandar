import { propEq } from "@avandar/utils";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import { getServiceFloorYFromX } from "./getServiceFloorYFromX";
import { getServiceWheelCenterYFromWheelGeometry } from "./getServiceWheelCenterYFromWheelGeometry";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./ChosenServiceAccess.schema";

/** Stock preset identity for Chosen Service Access text slots. */
export const CHOSEN_SERVICE_ACCESS_ITEM = "chosen-service-access";

/** Door, barrier, staff, and participant coordinates at one loop frame. */
export type ServiceAccessFramePose = {
  frame: number;
  chosenIndex: number;
  doorX: number;
  threshold: number;
  change: number;
  travel: number;
  participantX: number;
  participantY: number;
  rearY: number;
  frontY: number;
  leftFootX: number;
  rightFootX: number;
  leftFootY: number;
  rightFootY: number;
  handX: number;
  handY: number;
  staffHandX: number;
  staffHandY: number;
  showChoiceLabel: boolean;
};

type ServiceAccessDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor?: TextSlotIdentity;
};

type ParticipantContacts = Pick<
  ServiceAccessFramePose,
  | "rearY"
  | "participantY"
  | "frontY"
  | "leftFootX"
  | "rightFootX"
  | "leftFootY"
  | "rightFootY"
>;

type ServiceAccessSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

function _getTravelProgress(
  theme: ResolvedVideoTheme,
  frame: number,
  startFrame: number,
  authoredFrames: number,
): number {
  return getMotionEasingProgressFromTheme({
    theme,
    kind: "travel",
    frame,
    startFrame,
    authoredFrames,
  });
}

function _getParticipantContacts(
  input: Readonly<Input>,
  doorX: number,
  x: number,
  propulsion: number,
): ParticipantContacts {
  const { accessChange } = input;
  const rearY = getServiceWheelCenterYFromWheelGeometry({
    x: x - 6,
    radius: 21,
    doorX,
    accessChange,
  });
  const participantY =
    input.participantMobility === "wheelchair"
      ? rearY + 17
      : getServiceFloorYFromX({ x, doorX, accessChange });
  const frontY = getServiceWheelCenterYFromWheelGeometry({
    x: x + 27,
    radius: 6,
    doorX,
    accessChange,
  });
  const leftFootX = x - 12 - propulsion;
  const rightFootX = x + 12 + propulsion;
  return {
    rearY,
    participantY,
    frontY,
    leftFootX,
    rightFootX,
    leftFootY: getServiceFloorYFromX({ x: leftFootX, doorX, accessChange }),
    rightFootY: getServiceFloorYFromX({ x: rightFootX, doorX, accessChange }),
  };
}

function _getParticipantHandPose(
  input: Readonly<Input>,
  doorX: number,
  frame: number,
  participantX: number,
  propulsion: number,
  contacts: Readonly<ParticipantContacts>,
): { handX: number; handY: number } {
  const choosing = frame >= 24 && frame < 44;
  const wheelAngle = -Math.PI / 2 + propulsion * 0.08;
  return {
    handX: choosing
      ? participantX + Math.sign(doorX - participantX) * 50
      : input.participantMobility === "wheelchair"
        ? participantX - 6 + Math.cos(wheelAngle) * 20
        : participantX + 12 + propulsion,
    handY: choosing
      ? contacts.participantY - 70
      : input.participantMobility === "wheelchair"
        ? contacts.rearY + Math.sin(wheelAngle) * 20
        : contacts.participantY - 29,
  };
}

function _getStaffHandPose(
  input: Readonly<Input>,
  doorX: number,
  frame: number,
  change: number,
): { staffHandX: number; staffHandY: number } {
  const isHandling = frame >= 44 && frame < 77;
  const barrierX =
    input.accessChange === "clear-entrance"
      ? doorX - 30 + change * 94
      : doorX - 42 - 58 * change;
  return {
    staffHandX: isHandling ? barrierX : doorX + 42,
    staffHandY: isHandling
      ? input.accessChange === "unfold-ramp"
        ? 246 + (356 - 246) * change
        : 337
      : 270,
  };
}

function _samplePose(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  chosenIndex: number,
  frame: number,
): ServiceAccessFramePose {
  const doorX = getServiceAccessXFromIndex(chosenIndex, input.services.length);
  const threshold = input.accessChange === "clear-entrance" ? 356 : 326;
  const change = _getTravelProgress(theme, frame, 44, 32);
  const travel = _getTravelProgress(theme, frame, 78, 42);
  const approach = _getTravelProgress(theme, frame, 78, 20);
  const entry = _getTravelProgress(theme, frame, 98, 22);
  const participantX =
    frame < 98 ? 60 + (doorX - 100 - 60) * approach : doorX - 100 + 100 * entry;
  const propulsion = Math.sin(Math.PI * travel) * Math.sin(frame * 0.7) * 8;
  const contacts = _getParticipantContacts(
    input,
    doorX,
    participantX,
    propulsion,
  );
  const hand = _getParticipantHandPose(
    input,
    doorX,
    frame,
    participantX,
    propulsion,
    contacts,
  );
  const staffHand = _getStaffHandPose(input, doorX, frame, change);
  return {
    frame,
    chosenIndex,
    doorX,
    threshold,
    change,
    travel,
    participantX,
    ...contacts,
    ...hand,
    ...staffHand,
    showChoiceLabel: input.showChoiceLabel && frame >= 30,
  };
}

/** Returns the horizontal doorway center for a service slot index. */
export function getServiceAccessXFromIndex(
  index: number,
  serviceCount: number,
): number {
  return 160 + ((index + 0.5) * 640) / serviceCount;
}

/** Creates a non-text neighbor identity for Chosen Service Access slots. */
export function createServiceAccessNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: CHOSEN_SERVICE_ACCESS_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-box, rough-shape, or uncertified travel easing diagnostics. */
export function getServiceAccessSlotDiagnostic(
  options: Readonly<ServiceAccessDiagnosticOptions>,
): ServiceAccessSlotDiagnostic | undefined {
  const { theme, boxNeighbor, shapeNeighbor, motionNeighbor } = options;
  if (boxNeighbor && theme.semantic.sketch.box.roughness > 0) {
    return {
      unsupportedGeometry: "rough-box",
      unsupportedNeighbors: [boxNeighbor],
    };
  }
  if (shapeNeighbor && theme.semantic.sketch.shape.roughness > 0) {
    return {
      unsupportedGeometry: "rough-shape",
      unsupportedNeighbors: [shapeNeighbor],
    };
  }
  if (!motionNeighbor) {
    return undefined;
  }
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: ["travel"],
    neighbors: [motionNeighbor],
  });
}

/** Samples door, barrier, staff, and participant poses across 180 frames. */
export function getServiceAccessTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): ServiceAccessFramePose[] {
  const chosenIndex = input.services.findIndex(
    propEq("id", input.chosenServiceId),
  );
  return LOOP_FRAMES.map((frame) => {
    return _samplePose(input, theme, chosenIndex, frame);
  });
}
