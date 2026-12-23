import { getForwardProgress } from "../../primitives/getForwardProgress/getForwardProgress";
import { getLandingEasingFromCurve } from "../../primitives/getLandingEasingFromCurve/getLandingEasingFromCurve";
import type { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";

type Motion = ReturnType<typeof GraphicThemeHooks.useGraphicMotion>;

/** What one frame of the restore shows. */
export type RestoreMoment = {
  /** Whether the document already shows the saved version. */
  isRestored: boolean;
  /** How far the outline is from card to document, unset before it leaves. */
  outlineProgress: number | undefined;
};

/** The outline closes around the document on this frame, at every tempo. */
const ARRIVE_AT = 90;
/** Longest the outline travels, so that it never leaves before f44. */
const TRAVEL_FRAMES = 46;
/** The first card starts to appear on this frame. */
const FIRST_CARD_AT = 16;
/** The one frame on which every line and the status change, for good. */
const COMMIT_AT = 91;

/**
 * How visible one saved card is, for `SavedRevision`. The cards follow each
 * other as far apart as the theme asks, but all of them are there by the
 * time the outline may leave.
 */
export function getCardOpacityFromMotion({
  motion,
  frame,
  index,
}: Readonly<{ motion: Motion; frame: number; index: number }>): number {
  const latest = ARRIVE_AT - TRAVEL_FRAMES - motion.reveal.duration;
  const start = FIRST_CARD_AT + index * motion.stagger.list;
  return motion.reveal(frame, Math.min(latest, start));
}

/**
 * Reads the restore at one frame, for `RevisionRestore` to hand to the
 * document, the headings and the outline. A slower or faster theme changes
 * when the outline leaves, never when it arrives or when the document changes.
 */
export function getRestoreMomentFromMotion({
  motion,
  frame,
}: Readonly<{ motion: Motion; frame: number }>): RestoreMoment {
  const departAt =
    ARRIVE_AT - Math.min(TRAVEL_FRAMES, motion.scale(TRAVEL_FRAMES));
  return {
    isRestored: frame >= COMMIT_AT,
    outlineProgress:
      frame < departAt
        ? undefined
        : getForwardProgress({
            frame,
            from: departAt,
            to: ARRIVE_AT,
            easing: getLandingEasingFromCurve(motion.travel.easing),
          }),
  };
}
