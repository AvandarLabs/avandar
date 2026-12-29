import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { PeelbackSpan } from "./getPeelbackScheduleFromMotion";

type PeelbackOpacity = {
  /** How visible something is, faint on its cue and whole at the end. */
  getOpacity: (span: PeelbackSpan) => number;
  /** Whether it is drawn at all: from its cue on, or to be measured. */
  isDrawn: (span: PeelbackSpan) => boolean;
};

/**
 * Tells every part of the peelback that comes in how visible it is. Words are
 * also drawn while the text fit of all frames is measured, so one that does
 * not fit is found before it shows.
 */
export function usePeelbackOpacity(frame: number): PeelbackOpacity {
  const { ghost } = GraphicThemeHooks.useGraphicTokens().alpha;
  const { easing } = GraphicThemeHooks.useGraphicMotion().reveal;
  const isMeasuring = useTextFitCollector() !== undefined;
  return {
    getOpacity: ({ from, to }) => {
      const progress = getSteadyProgress({ frame, from, to, easing });
      return frame < from ? 0 : ghost + (1 - ghost) * progress;
    },
    isDrawn: ({ from }) => {
      return frame >= from || isMeasuring;
    },
  };
}
