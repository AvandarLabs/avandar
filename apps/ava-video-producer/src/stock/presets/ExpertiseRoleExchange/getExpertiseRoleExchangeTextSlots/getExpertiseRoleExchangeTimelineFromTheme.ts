import { propEq } from "@avandar/utils";
import { createVideoMotionScalesFromTokens } from "../../../../videoTheme/makeVideoMotionFromTokens/createVideoMotionScalesFromTokens";
import { getMotionEasingProgressFromTheme } from "../../../primitives/getMotionEasingProgressFromTheme";
import {
  DEMONSTRATE_CUE,
  HANDOFF_CUE,
  RELEASE_CUE,
  SECOND_DEMONSTRATION_CUE,
} from "../exchangeTiming";
import {
  getExpertiseSeatX,
  type ExpertiseFramePose,
  type ExpertiseHandPose,
} from "../ExpertiseRoleExchangeTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { Input } from "../ExpertiseRoleExchange.schema";

type HandPoseOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
  frame: number;
  index: 0 | 1;
  toolX: number;
  reach: number;
  firstExpert: number;
};

type FramePoseOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
  frame: number;
  listStagger: number;
  firstExpert: number;
};

type VisibilityFlags = Pick<
  ExpertiseFramePose,
  | "peopleVisible"
  | "demonstrateVisible"
  | "worktableVisible"
  | "toolVisible"
  | "topicLabelVisible"
  | "summaryVisible"
  | "closingVisible"
>;

const REACH_FRAMES = 15;
const DEMONSTRATION_FRAMES = 22;
const TOPIC_FRAMES = 10;
const SUMMARY_FRAMES = 8;
const CLOSING_FRAMES = 10;
const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

function _isRevealVisible(
  theme: ResolvedVideoTheme,
  frame: number,
  startFrame: number,
  authoredFrames: number,
): boolean {
  return (
    getMotionEasingProgressFromTheme({
      theme,
      kind: "reveal",
      frame,
      startFrame,
      authoredFrames,
    }) > 0
  );
}

function _getVisibilityFlags(
  theme: ResolvedVideoTheme,
  frame: number,
  listStagger: number,
): VisibilityFlags {
  const { motion } = theme.semantic;
  const revealDur = motion.reveal.duration ?? motion.panel;
  return {
    peopleVisible: [
      _isRevealVisible(theme, frame, 12, revealDur),
      _isRevealVisible(theme, frame, 12 + listStagger, revealDur),
    ],
    demonstrateVisible: _isRevealVisible(
      theme,
      frame,
      DEMONSTRATE_CUE,
      revealDur,
    ),
    worktableVisible: _isRevealVisible(theme, frame, 16, revealDur),
    toolVisible: _isRevealVisible(theme, frame, DEMONSTRATE_CUE, motion.panel),
    topicLabelVisible: _isRevealVisible(
      theme,
      frame,
      DEMONSTRATE_CUE,
      TOPIC_FRAMES,
    ),
    summaryVisible: _isRevealVisible(theme, frame, 131, SUMMARY_FRAMES),
    closingVisible: _isRevealVisible(theme, frame, 137, CLOSING_FRAMES),
  };
}

function _getHandPose(options: Readonly<HandPoseOptions>): ExpertiseHandPose {
  const { input, theme, frame, index, toolX, reach, firstExpert } = options;
  const { seatX } = getExpertiseSeatX(input, index);
  const restingX = seatX + (index === 0 ? 22 : -22);
  const topicIndex = frame < HANDOFF_CUE ? 0 : 1;
  const isExpert = input.people[index].id === input.topics[topicIndex].expertId;
  const transfer = frame >= HANDOFF_CUE && frame <= SECOND_DEMONSTRATION_CUE;
  const { tempo } = theme.semantic.motion;
  const contact = transfer
    ? index === firstExpert
      ? 1 -
        getMotionEasingProgressFromTheme({
          theme,
          kind: "exit",
          frame,
          startFrame: RELEASE_CUE,
          authoredFrames: (SECOND_DEMONSTRATION_CUE - RELEASE_CUE) * tempo,
        })
      : getMotionEasingProgressFromTheme({
          theme,
          kind: "entrance",
          frame,
          startFrame: HANDOFF_CUE,
          authoredFrames: (RELEASE_CUE - HANDOFF_CUE) * tempo,
        })
    : isExpert
      ? reach
      : 0;
  return {
    seatX,
    handX: restingX + (toolX - restingX) * contact,
    handY: 315 + (325 - 315) * contact,
  };
}

function _getToolStateAtFrame(
  theme: ResolvedVideoTheme,
  frame: number,
  firstExpert: number,
): { topicIndex: 0 | 1; toolX: number; reach: number; demonstration: number } {
  const { tempo } = theme.semantic.motion;
  const isFirst = frame < HANDOFF_CUE;
  const passage = getMotionEasingProgressFromTheme({
    theme,
    kind: "travel",
    frame,
    startFrame: HANDOFF_CUE,
    authoredFrames: (SECOND_DEMONSTRATION_CUE - HANDOFF_CUE) * tempo,
  });
  const startToolX = firstExpert === 0 ? 380 : 580;
  const endToolX = firstExpert === 0 ? 580 : 380;
  return {
    topicIndex: isFirst ? 0 : 1,
    toolX: startToolX + (endToolX - startToolX) * passage,
    reach: getMotionEasingProgressFromTheme({
      theme,
      kind: "entrance",
      frame,
      startFrame: DEMONSTRATE_CUE,
      authoredFrames: REACH_FRAMES,
    }),
    demonstration: getMotionEasingProgressFromTheme({
      theme,
      kind: "entrance",
      frame,
      startFrame: isFirst ? DEMONSTRATE_CUE : SECOND_DEMONSTRATION_CUE,
      authoredFrames: DEMONSTRATION_FRAMES,
    }),
  };
}

function _getFramePose(
  options: Readonly<FramePoseOptions>,
): ExpertiseFramePose {
  const { input, theme, frame, listStagger, firstExpert } = options;
  const { topicIndex, toolX, reach, demonstration } = _getToolStateAtFrame(
    theme,
    frame,
    firstExpert,
  );
  return {
    frame,
    topicIndex,
    toolX,
    demonstration,
    ..._getVisibilityFlags(theme, frame, listStagger),
    hands: [
      _getHandPose({
        input,
        theme,
        frame,
        index: 0,
        toolX,
        reach,
        firstExpert,
      }),
      _getHandPose({
        input,
        theme,
        frame,
        index: 1,
        toolX,
        reach,
        firstExpert,
      }),
    ],
  };
}

function _buildPoseKey(pose: Readonly<ExpertiseFramePose>): string {
  const handsKey = pose.hands
    .map((hand) => {
      return `${hand.handX}:${hand.handY}`;
    })
    .join(",");
  return `${pose.topicIndex}|${pose.toolX}|${pose.demonstration}|${pose.peopleVisible.join(",")}|${pose.demonstrateVisible}|${pose.worktableVisible}|${pose.toolVisible}|${pose.topicLabelVisible}|${pose.summaryVisible}|${pose.closingVisible}|${handsKey}`;
}

/**
 * Evaluates deduplicated visibility, tool, and hand snapshots across frames
 * `0..179` for `expertise-role-exchange`.
 */
export function getExpertiseRoleExchangeTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): ExpertiseFramePose[] {
  const { scaleStagger } = createVideoMotionScalesFromTokens(
    theme.semantic.motion,
  );
  const listStagger = scaleStagger(theme.semantic.motion.stagger.list);
  const firstExpert = input.people.findIndex(
    propEq("id", input.topics[0].expertId),
  );
  const seen = new Set<string>();
  return LOOP_FRAMES.flatMap((frame) => {
    const pose = _getFramePose({
      input,
      theme,
      frame,
      listStagger,
      firstExpert,
    });
    const key = _buildPoseKey(pose);
    if (seen.has(key)) {
      return [];
    }
    seen.add(key);
    return [pose];
  });
}
