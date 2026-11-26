import { createVideoMotionScalesFromTokens } from "../../../videoTheme/makeVideoMotionFromTokens/createVideoMotionScalesFromTokens";
import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./ReferralConsentWithdrawal.schema";

/** Stock preset identity for Referral Consent Withdrawal text slots. */
export const REFERRAL_CONSENT_ITEM = "referral-consent-withdrawal";

/** Half-width of unscaled 1 px SVG strokes in Referral Consent Withdrawal. */
export const CONSENT_UNIT_HALF_STROKE = 0.5;

/** Motion easing kinds animating consent withdrawal geometry. */
export type ConsentMotionKind = "entrance";

/** Scaled stroke half-widths and corner radii for consent scene geometry. */
export type ConsentThemeMetrics = {
  emphasisHalf: number;
  heavyHalf: number;
  personHalf: number;
  phoneHandsetHalf: number;
  slipRadius: number;
  contactRadius: number;
  phoneRadius: number;
  recordRadius: number;
};

/** Endpoints of one round-capped hand line segment in viewBox coordinates. */
export type ConsentSegment = Readonly<{
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  isMoving: boolean;
}>;

/** Prepared contact pose and optional worker hand segment at one frame. */
export type ConsentContactPose = {
  progress: number;
  x: number;
  y: number;
  isHeld: boolean;
  isHandling: boolean;
  hand: ConsentSegment | undefined;
};

/** Complete permission turns and contact poses at one integer frame. */
export type ConsentFramePose = {
  frame: number;
  permissionTurns: number[];
  turningHand: ConsentSegment | undefined;
  contacts: ConsentContactPose[];
};

/** Geometry diagnostic fields attached to a wrapped consent text slot. */
export type ConsentSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

type ConsentDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionKinds?: readonly ConsentMotionKind[];
  motionNeighbor?: TextSlotIdentity;
};

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

function _getPermissionTurnAtFrame(
  withdrawnIndex: number,
  frame: number,
  theme: ResolvedVideoTheme,
  scaleStagger: (frames: number) => number,
): number {
  if (withdrawnIndex < 0) {
    return 0;
  }
  return getMotionEasingProgressFromTheme({
    theme,
    kind: "entrance",
    frame,
    startFrame: 36 + withdrawnIndex * scaleStagger(8),
    authoredFrames: theme.semantic.motion.whip,
  });
}

function _getTurningHandAtFrame(
  input: Readonly<Input>,
  withdrawnIds: readonly string[],
  frame: number,
  theme: ResolvedVideoTheme,
  scaleStagger: (frames: number) => number,
): ConsentSegment | undefined {
  if (frame < 36 || frame >= 60 || withdrawnIds.length === 0) {
    return undefined;
  }
  const activeIndex = Math.min(
    withdrawnIds.length - 1,
    Math.max(0, Math.floor((frame - 36) / 8)),
  );
  const activeTurn = getMotionEasingProgressFromTheme({
    theme,
    kind: "entrance",
    frame,
    startFrame: 36 + activeIndex * scaleStagger(8),
    authoredFrames: theme.semantic.motion.whip,
  });
  const handX = 278 + 230 * (0.12 + 0.88 * Math.abs(2 * activeTurn - 1));
  const targetIndex = input.permissions.findIndex((permission) => {
    return permission.id === withdrawnIds[activeIndex];
  });
  return {
    x1: 200,
    y1: 150,
    x2: handX,
    y2: 190 + targetIndex * 102 + 45,
    isMoving: activeTurn !== 0,
  };
}

function _getContactPoseAtFrame(
  index: number,
  heldOrder: number,
  frame: number,
  theme: ResolvedVideoTheme,
  scaleStagger: (frames: number) => number,
): ConsentContactPose {
  const startFrame = 60 + heldOrder * scaleStagger(16);
  const progress =
    heldOrder < 0
      ? 0
      : getMotionEasingProgressFromTheme({
          theme,
          kind: "entrance",
          frame,
          startFrame,
          authoredFrames: 16,
        });
  const x = 520 + 40 * progress;
  const y = 194 + index * 102 - 20 * Math.sin(progress * Math.PI);
  const isHandling =
    heldOrder >= 0 &&
    frame >= startFrame &&
    frame <= 76 + heldOrder * scaleStagger(16);
  return {
    progress,
    x,
    y,
    isHeld: progress === 1,
    isHandling,
    hand: isHandling
      ? { x1: 760, y1: 150, x2: x + 350, y2: y + 28, isMoving: progress !== 0 }
      : undefined,
  };
}

function _getHeldContactOrders(input: Readonly<Input>): number[] {
  const withdrawnSet = new Set(
    input.permissions
      .filter((permission) => {
        return permission.withdrawn;
      })
      .map((permission) => {
        return permission.id;
      }),
  );
  const flags = input.plannedContacts.map((contact) => {
    return withdrawnSet.has(contact.permissionId);
  });
  return flags.map((isHeld, index) => {
    return isHeld ? flags.slice(0, index).filter(Boolean).length : -1;
  });
}

/** Returns scaled stroke half-widths and corner radii for the consent scene. */
export function getConsentThemeMetrics(
  theme: ResolvedVideoTheme,
): ConsentThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    emphasisHalf: scales.stroke(theme.semantic.stroke.emphasis) / 2,
    heavyHalf: scales.stroke(theme.semantic.stroke.heavy) / 2,
    personHalf: scales.stroke(2.5) / 2,
    phoneHandsetHalf: scales.stroke(5) / 2,
    slipRadius: scales.corner(5),
    contactRadius: scales.corner(5),
    phoneRadius: scales.corner(theme.semantic.corner.cell),
    recordRadius: scales.corner(theme.semantic.corner.chip),
  };
}

/** Creates a non-text neighbor identity for consent geometry diagnostics. */
export function createConsentNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return { item: REFERRAL_CONSENT_ITEM, slotId, fieldPath: [], tokenPath };
}

/** Returns rough-box, rough-shape, or uncertified motion easing diagnostics. */
export function getConsentSlotDiagnostic(
  options: Readonly<ConsentDiagnosticOptions>,
): ConsentSlotDiagnostic | undefined {
  const {
    theme,
    boxNeighbor,
    shapeNeighbor,
    motionKinds = [],
    motionNeighbor,
  } = options;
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
  if (motionKinds.length === 0 || !motionNeighbor) {
    return undefined;
  }
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: motionKinds,
    neighbors: [motionNeighbor],
  });
}

/** Samples permission turns, hand, and contact poses across 180 frames. */
export function getConsentTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): ConsentFramePose[] {
  const { scaleStagger } = createVideoMotionScalesFromTokens(
    theme.semantic.motion,
  );
  const withdrawnIds: string[] = [];
  const withdrawnIndexById = new Map<string, number>();
  input.permissions.forEach((permission) => {
    if (permission.withdrawn) {
      withdrawnIndexById.set(permission.id, withdrawnIds.length);
      withdrawnIds.push(permission.id);
    }
  });
  const heldOrders = _getHeldContactOrders(input);
  return LOOP_FRAMES.map((frame) => {
    return {
      frame,
      permissionTurns: input.permissions.map((permission) => {
        const order = withdrawnIndexById.get(permission.id) ?? -1;
        return _getPermissionTurnAtFrame(order, frame, theme, scaleStagger);
      }),
      turningHand: _getTurningHandAtFrame(
        input,
        withdrawnIds,
        frame,
        theme,
        scaleStagger,
      ),
      contacts: input.plannedContacts.map((_contact, index) => {
        const order = heldOrders[index];
        return _getContactPoseAtFrame(index, order, frame, theme, scaleStagger);
      }),
    };
  });
}
