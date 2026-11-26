import { createVideoMotionScalesFromTokens } from "../../../../videoTheme/makeVideoMotionFromTokens/createVideoMotionScalesFromTokens";
import { getMotionEasingProgressFromTheme } from "../../../primitives/getMotionEasingProgressFromTheme";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { Input } from "../RecipientConfirmedHandover.schema";
import type {
  HandoverFramePose,
  HandoverUnitPose,
} from "../RecipientConfirmedHandoverTextGeometry";

type SelectionItem = {
  contentIndex: number;
  unitIndex: number;
};

type RecipientApproachOptions = {
  theme: ResolvedVideoTheme;
  frame: number;
  ordinal: number;
  start: number;
  previous: Readonly<{ x: number; y: number }>;
  product: Readonly<{ x: number; y: number }>;
};

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

function _mix(progress: number, fromValue: number, toValue: number): number {
  return fromValue + (toValue - fromValue) * progress;
}

function _getProgress(
  theme: ResolvedVideoTheme,
  kind: "travel" | "entrance" | "reveal",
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

function _getUnitPose(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  frame: number,
  contentIndex: number,
  unitIndex: number,
): HandoverUnitPose {
  const content = input.contents[contentIndex];
  const scales = createVideoMotionScalesFromTokens(theme.semantic.motion);
  const ordinal =
    input.contents.slice(0, contentIndex).reduce((sum, item) => {
      return sum + item.selectedUnits;
    }, 0) + unitIndex;
  const travel =
    unitIndex < content.selectedUnits
      ? _getProgress(
          theme,
          "travel",
          frame,
          34 + ordinal * scales.scaleStagger(14),
          10,
        )
      : 0;
  return {
    contentIndex,
    unitIndex,
    x: _mix(travel, 205 + unitIndex * 32, 542 + unitIndex * 32),
    y: 190 + contentIndex * 80,
    travel,
  };
}

function _getSelections(input: Readonly<Input>): SelectionItem[] {
  return input.contents.flatMap((content, contentIndex) => {
    return Array.from({ length: content.selectedUnits }, (_u, unitIndex) => {
      return { contentIndex, unitIndex };
    });
  });
}

function _getRecipientApproachAndBody({
  theme,
  frame,
  ordinal,
  start,
  previous,
  product,
}: Readonly<RecipientApproachOptions>): {
  recipientX: number;
  recipientY: number;
  finalReach: number;
} {
  const approach = _getProgress(
    theme,
    "entrance",
    frame,
    start + (ordinal === 0 ? 0 : 1),
    ordinal === 0 ? 4 : 3,
  );
  const waypoint = Math.min(1, approach * 3);
  const vertical = Math.max(0, Math.min(1, approach * 3 - 1));
  const finalReach = Math.max(0, approach * 3 - 2);
  return {
    recipientX: _mix(
      finalReach,
      _mix(waypoint, previous.x + 38, 480),
      product.x + 38,
    ),
    recipientY: _mix(vertical, previous.y + 35, product.y + 35),
    finalReach,
  };
}

function _getPreviousTarget(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  selections: readonly SelectionItem[],
  ordinal: number,
): { x: number; y: number } {
  if (ordinal === 0) {
    return { x: 362, y: 105 };
  }
  const prior = selections[ordinal - 1];
  return _getUnitPose(input, theme, 150, prior.contentIndex, prior.unitIndex);
}

type RecipientHandOptions = RecipientApproachOptions & {
  selectionCount: number;
  body: Readonly<{
    recipientX: number;
    recipientY: number;
    finalReach: number;
  }>;
};

function _getRecipientHand({
  theme,
  frame,
  ordinal,
  start,
  selectionCount,
  body,
  previous,
  product,
}: Readonly<RecipientHandOptions>): { handX: number; handY: number } {
  const scales = createVideoMotionScalesFromTokens(theme.semantic.motion);
  const release = _getProgress(
    theme,
    "entrance",
    frame,
    30 + selectionCount * scales.scaleStagger(14),
    theme.semantic.motion.press,
  );
  const grip = body.finalReach * (1 - release);
  const withdraw =
    ordinal === 0 ? 1 : _getProgress(theme, "entrance", frame, start, 1);
  return {
    handX: _mix(
      withdraw,
      previous.x + 12,
      _mix(grip, body.recipientX - 12, product.x + 12),
    ),
    handY: _mix(
      withdraw,
      previous.y,
      _mix(grip, body.recipientY + 8, product.y),
    ),
  };
}

type RecipientPose = {
  recipientX: number;
  recipientY: number;
  handX: number;
  handY: number;
};

function _getRecipientAtFrame(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  selections: readonly SelectionItem[],
  frame: number,
): RecipientPose {
  const scales = createVideoMotionScalesFromTokens(theme.semantic.motion);
  const ordinal = Math.max(
    0,
    Math.min(selections.length - 1, Math.floor((frame - 30) / 14)),
  );
  const current = selections[ordinal];
  const product = _getUnitPose(
    input,
    theme,
    frame,
    current.contentIndex,
    current.unitIndex,
  );
  const previous = _getPreviousTarget(input, theme, selections, ordinal);
  const start = 30 + ordinal * scales.scaleStagger(14);
  const approachOptions = { theme, frame, ordinal, start, previous, product };
  const body = _getRecipientApproachAndBody(approachOptions);
  const hand = _getRecipientHand({
    ...approachOptions,
    selectionCount: selections.length,
    body,
  });
  return { recipientX: body.recipientX, recipientY: body.recipientY, ...hand };
}

/** Samples recipient, unit, receipt count, and reveal poses on 0..179. */
export function getHandoverTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): HandoverFramePose[] {
  const selections = _getSelections(input);
  const { motion } = theme.semantic;
  const revealDuration = motion.reveal.duration ?? motion.panel;
  return LOOP_FRAMES.map((frame) => {
    const units = input.contents.flatMap((content, contentIndex) => {
      return Array.from({ length: content.offeredUnits }, (_u, unitIndex) => {
        return _getUnitPose(input, theme, frame, contentIndex, unitIndex);
      });
    });
    const receivedCounts = input.contents.map((_content, contentIndex) => {
      return units.filter((unit) => {
        return unit.contentIndex === contentIndex && unit.travel === 1;
      }).length;
    });
    const recipient = _getRecipientAtFrame(input, theme, selections, frame);
    const ackVisible =
      _getProgress(theme, "reveal", frame, 114, revealDuration) > 0;
    return { frame, ...recipient, units, receivedCounts, ackVisible };
  });
}
