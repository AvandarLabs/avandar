import { propEq } from "@avandar/utils";
import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./PersonLedSupportCalendar.schema";

/** Stock preset identity for Person-Led Support Calendar text slots. */
export const PLANNER_CALENDAR_ITEM = "person-led-support-calendar";

/** Half of the literal 1 px SVG stroke on planner grid rects and ghosts. */
export const PLANNER_UNIT_HALF_STROKE = 0.5;

/** Scaled stroke half-widths and corner radii for planner graphics. */
export type PlannerThemeMetrics = {
  defaultHalf: number;
  outlineHalf: number;
  heavyHalf: number;
  emphasisHalf: number;
  personHalf: number;
  panelRadius: number;
  bookingRadius: number;
};

/** Authored planner booking rectangle in viewBox units. */
export type PlannerCellBox = {
  x: number;
  y: number;
  width: number;
  height: number;
};

/** Visibility and pose state for one frame of Person-Led Support Calendar. */
export type PlannerFramePose = {
  frame: number;
  isProposal: boolean;
  ghostVisible: boolean;
  supportX: number;
  supportY: number;
  supportWidth: number;
  supportHeight: number;
  participantX: number;
  participantY: number;
  workerX: number;
  workerY: number;
  agreementMarkVisible: boolean;
  agreementCopyVisible: boolean;
};

type PlannerDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor: TextSlotIdentity;
};

type PlannerSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

type PlannerHandPoses = {
  participantX: number;
  participantY: number;
  workerX: number;
  workerY: number;
};

type PlannerTimelineParams = {
  input: Input;
  theme: ResolvedVideoTheme;
  initial: PlannerCellBox;
  agreed: PlannerCellBox;
  revealAuthored: number;
};

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

function _mix(progress: number, fromValue: number, toValue: number): number {
  return fromValue + (toValue - fromValue) * progress;
}

function _getProgress(
  theme: ResolvedVideoTheme,
  kind: "travel" | "entrance" | "reveal" | "exit",
  frame: number,
  startFrame: number,
  authoredFrames: number,
): number {
  return getMotionEasingProgressFromTheme({
    theme,
    kind,
    frame,
    startFrame,
    authoredFrames,
  });
}

/** Returns scaled stroke half-widths and corner radii for planner shapes. */
export function getPlannerThemeMetrics(
  theme: ResolvedVideoTheme,
): PlannerThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    defaultHalf: scales.stroke(theme.semantic.stroke.default) / 2,
    outlineHalf: scales.stroke(theme.semantic.stroke.outline) / 2,
    heavyHalf: scales.stroke(theme.semantic.stroke.heavy) / 2,
    emphasisHalf: scales.stroke(theme.semantic.stroke.emphasis) / 2,
    personHalf: (scales.stroke(2.5) / 2) * (72 / 48),
    panelRadius: scales.corner(theme.semantic.corner.panel),
    bookingRadius: scales.corner(5),
  };
}

/** Computes a commitment's initial or agreed cell rectangle in viewBox px. */
export function getPlannerCellBox(
  options: Readonly<{
    input: Input;
    commitment: Input["commitments"][number];
    agreed: boolean;
  }>,
): PlannerCellBox {
  const { input, commitment, agreed } = options;
  const column = input.days.findIndex(
    propEq("id", agreed ? commitment.agreedDayId : commitment.initialDayId),
  );
  const row = input.timeBands.findIndex(
    propEq("id", agreed ? commitment.agreedBandId : commitment.initialBandId),
  );
  return {
    x: 240 + (column * 540) / input.days.length + 4,
    y: 214 + (row * 228) / input.timeBands.length + 4,
    width: 540 / input.days.length - 8,
    height: 228 / input.timeBands.length - 4,
  };
}

/** Creates a non-text neighbor identity for planner slot diagnostics. */
export function createPlannerNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: PLANNER_CALENDAR_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-profile or uncertified easing diagnostics for a slot. */
export function getPlannerSlotDiagnostic(
  options: Readonly<PlannerDiagnosticOptions>,
): PlannerSlotDiagnostic | undefined {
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
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: ["travel", "entrance", "reveal", "exit"],
    neighbors: [motionNeighbor],
  });
}

function _getSupportPose(
  params: Readonly<PlannerTimelineParams>,
  frame: number,
): PlannerCellBox {
  const { theme, initial, agreed } = params;
  const proposal = _getProgress(theme, "travel", frame, 12, 24);
  const carry = _getProgress(theme, "travel", frame, 52, 48);
  const x =
    frame < 52
      ? _mix(proposal, 790, initial.x)
      : _mix(carry, initial.x, agreed.x);
  const y =
    frame < 52
      ? _mix(proposal, 196, initial.y)
      : _mix(carry, initial.y, agreed.y) - 22 * Math.sin(Math.PI * carry);
  const width = frame < 36 ? _mix(proposal, 120, initial.width) : initial.width;
  return { x, y, width, height: initial.height };
}

function _getHandPoses(
  params: Readonly<PlannerTimelineParams>,
  frame: number,
  grip: Readonly<{ x: number; y: number }>,
): PlannerHandPoses {
  const { theme, revealAuthored } = params;
  const participantContact =
    frame < 52
      ? _getProgress(theme, "entrance", frame, 36, 16)
      : 1 - _getProgress(theme, "reveal", frame, 100, revealAuthored);
  const proposalContact = 1 - _getProgress(theme, "exit", frame, 36, 16);
  const agreementContact =
    _getProgress(theme, "entrance", frame, 100, 20) *
    (1 - _getProgress(theme, "reveal", frame, 132, revealAuthored));
  return {
    participantX: _mix(participantContact, 150, grip.x),
    participantY: _mix(participantContact, 180, grip.y),
    workerX:
      frame < 80
        ? _mix(proposalContact, 835, grip.x)
        : _mix(agreementContact, 835, 660),
    workerY:
      frame < 80
        ? _mix(proposalContact, 170, grip.y)
        : _mix(agreementContact, 170, 490),
  };
}

function _buildFramePose(
  params: Readonly<PlannerTimelineParams>,
  frame: number,
): PlannerFramePose {
  const { input, theme, revealAuthored } = params;
  const support = _getSupportPose(params, frame);
  const hands = _getHandPoses(params, frame, {
    x: support.x + support.width / 2,
    y: support.y,
  });
  const agreementReveal = _getProgress(
    theme,
    "reveal",
    frame,
    120,
    revealAuthored,
  );
  return {
    frame,
    isProposal: frame < 100,
    ghostVisible: input.showOriginalAppointment && frame >= 52,
    supportX: support.x,
    supportY: support.y,
    supportWidth: support.width,
    supportHeight: support.height,
    ...hands,
    agreementMarkVisible:
      agreementReveal > 0 && _getProgress(theme, "reveal", frame, 120, 1) > 0,
    agreementCopyVisible: agreementReveal > 0,
  };
}

/** Samples moving appointment, hands, and agreement poses across all frames. */
export function getPlannerTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): PlannerFramePose[] {
  const support = input.commitments.find(propEq("kind", "support"));
  if (!support) {
    return [];
  }
  const params: PlannerTimelineParams = {
    input,
    theme,
    initial: getPlannerCellBox({ input, commitment: support, agreed: false }),
    agreed: getPlannerCellBox({ input, commitment: support, agreed: true }),
    revealAuthored:
      theme.semantic.motion.reveal.duration ?? theme.semantic.motion.panel,
  };
  return LOOP_FRAMES.map((frame) => {
    return _buildFramePose(params, frame);
  });
}
