import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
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
/** A card is whole before the next cue, however slowly the theme reveals. */
const LONGEST_REVEAL = 19;
/** What a card shows at least after its cue, however slow the reveal. */
const FAINTEST = 0.2;
/** When the arms go down again, and when they are down at the latest. */
const GESTURE = { lowering: 12, latestEnd: 19 };

type SceneMotion = Pick<
  VideoMotion,
  "chip" | "reveal" | "travel" | "entrance" | "depart"
>;

type WordingOptions = { frame: number; motion: SceneMotion; cue: number };

type StepOptions = {
  frame: number;
  motion: SceneMotion;
  from: number;
  length: number;
  curve: "reveal" | "travel" | "entrance" | "depart";
};

/** How far one step has come, with the easing the theme gives such a step. */
function _getShare({
  frame,
  motion,
  from,
  length,
  curve,
}: Readonly<StepOptions>): number {
  return getSteadyProgress({
    frame,
    from,
    to: from + length,
    easing: motion[curve].easing,
  });
}

/** The arms of whoever says it go up on the cue and down again. */
function _getGesture({ frame, motion, cue }: Readonly<WordingOptions>): number {
  const { lowering, latestEnd } = GESTURE;
  const raised = _getShare({
    frame,
    motion,
    from: cue,
    length: Math.min(lowering, motion.chip),
    curve: "entrance",
  });
  const lowered = _getShare({
    frame,
    motion,
    from: cue + lowering,
    length: Math.min(latestEnd - lowering, motion.chip),
    curve: "depart",
  });
  return raised * (1 - lowered);
}

function _getWordingState(options: Readonly<WordingOptions>): WordingState {
  const { frame, motion, cue } = options;
  const length = Math.min(LONGEST_REVEAL, motion.reveal.duration);
  const arrival = { frame, motion, from: cue, length };
  const shown = _getShare({ ...arrival, curve: "reveal" });
  return {
    isMounted: frame >= cue,
    opacity: frame > cue ? Math.max(FAINTEST, shown) : 0,
    linked: _getShare({ ...arrival, curve: "travel" }),
    gesture: _getGesture(options),
  };
}

/**
 * The dialogue on one frame, for `InterpretedCaseDialogue`. A card, its link
 * and the arms of whoever says it all start on one cue. The card and the link
 * take as long as the theme reveals things. The arms are down again before the
 * next cue, so only one person ever gestures.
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
