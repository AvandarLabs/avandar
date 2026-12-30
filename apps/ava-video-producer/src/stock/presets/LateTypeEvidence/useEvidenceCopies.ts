import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { EVIDENCE_CUES } from "./evidenceCues.constants";

/** The first and the last frame of a copy on its way. */
export type EvidenceCopy = { from: number; landed: number };

/** Frames a copy takes, and the fewest it takes in a quick theme. */
const TRAVEL = { usual: 14, least: 8 };
/** Frames between two rows, so that they never leave together. */
const LEAST_STAGGER = 2;

/**
 * When the copy of each row leaves and lands. The rows go one after the
 * other in every theme, and the last one is there before the final hold.
 */
export function useEvidenceCopies(numRows: number): EvidenceCopy[] {
  const { scale, stagger } = GraphicThemeHooks.useGraphicMotion();
  const { copies, copiesLanded } = EVIDENCE_CUES;
  const numFrames = copiesLanded - copies;
  const most = (numFrames - TRAVEL.least) / (numRows - 1);
  const delay = Math.min(Math.max(stagger.list || 0, LEAST_STAGGER), most);
  const travel = Math.min(
    scale(TRAVEL.usual),
    numFrames - delay * (numRows - 1),
  );
  return Array.from({ length: numRows }, (_, index) => {
    const from = copies + index * delay;
    return { from, landed: from + travel };
  });
}
