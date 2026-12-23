import { getForwardProgress } from "../../primitives/getForwardProgress/getForwardProgress";
import { getLandingEasingFromCurve } from "../../primitives/getLandingEasingFromCurve/getLandingEasingFromCurve";
import { WORDING_ROLES, type WordingRole } from "./getDialogueLayout";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";

/** How far one wording has come, each share from 0 to 1. */
export type WordingState = {
  /** Whether its card is there at all, from its cue on. */
  isMounted: boolean;
  opacity: number;
  /** How far its link has grown from the original. */
  linked: number;
  /** How far whoever says it has raised their arms. */
  gesture: number;
};

/** Both wordings of one turn. */
export type TurnState = Record<WordingRole, WordingState>;

/** The frames each turn's wordings are said on. */
const CUES: ReadonlyArray<Record<WordingRole, number>> = [
  { original: 24, interpreted: 44 },
  { original: 80, interpreted: 100 },
];
const REVEAL_LENGTH = 10;
/** When the arms go down again, and when they are down at the latest. */
const GESTURE = { lowering: 12, latestEnd: 19 };

type SceneMotion = Pick<
  VideoMotion,
  "scale" | "chip" | "reveal" | "travel" | "entrance" | "depart"
>;

function _getWordingState({
  frame,
  motion,
  cue,
}: Readonly<{
  frame: number;
  motion: SceneMotion;
  cue: number;
}>): WordingState {
  const getShare = ({
    from,
    length,
    curve,
  }: Readonly<{
    from: number;
    length: number;
    curve: "reveal" | "travel" | "entrance" | "depart";
  }>): number => {
    return getForwardProgress({
      frame,
      from,
      to: from + length,
      easing: getLandingEasingFromCurve(motion[curve].easing),
    });
  };
  const { lowering, latestEnd } = GESTURE;
  const revealLength = motion.scale(REVEAL_LENGTH);
  const raised = getShare({
    from: cue,
    length: Math.min(lowering, motion.chip),
    curve: "entrance",
  });
  const lowered = getShare({
    from: cue + lowering,
    length: Math.min(latestEnd - lowering, motion.chip),
    curve: "depart",
  });
  return {
    isMounted: frame >= cue,
    opacity: getShare({ from: cue, length: revealLength, curve: "reveal" }),
    linked: getShare({ from: cue, length: revealLength, curve: "travel" }),
    gesture: raised * (1 - lowered),
  };
}

/**
 * The dialogue on one frame, for `InterpretedCaseDialogue`. A card, its link
 * and the arms of whoever says it all start on one cue. The arms are down
 * again before the next cue, so only one person ever gestures.
 */
export function getDialogueSceneFromFrame({
  frame,
  motion,
}: Readonly<{ frame: number; motion: SceneMotion }>): TurnState[] {
  return CUES.map((cues) => {
    const [original, interpreted] = WORDING_ROLES.map((role) => {
      return _getWordingState({ frame, motion, cue: cues[role] });
    });
    return { original, interpreted };
  });
}
