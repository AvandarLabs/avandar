import {
  useEffect,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react";
import { useFrames } from "../../galleryClockHelpers";
import { isReducedMotionPreferred } from "../../isReducedMotionPreferred";
import { PreviewMotionCanvas } from "../PreviewMotionCanvas/PreviewMotionCanvas";
import { PreviewPlaybackControls } from "../PreviewPlaybackControls/PreviewPlaybackControls";
import type { VideoThemeIssue } from "../../../../videoTheme/videoTheme.types";
import type { useObservedTokenUsage } from "../../../../videoThemeEditor/createObservedTokenUsage/useObservedTokenUsage";
import type { ProposedFitFix } from "../../../../videoThemeEditor/FontFitStatus/proposedFitFixes/proposedFitFixes.types";
import type { StockPreviewFitState } from "../useStockPreviewFitState";

type Props = {
  fitState: StockPreviewFitState;
  initialPlaying: boolean;
  loopFrames: number;
  usage: ReturnType<typeof useObservedTokenUsage>;
  capabilityIssues?: readonly VideoThemeIssue[];
  capabilityFixes?: readonly ProposedFitFix[];
  proposedFixes?: readonly ProposedFitFix[];
  onApplyFix?: (fix: ProposedFitFix) => void;
};

function usePlayingUnlessReducedMotion(
  initialPlaying: boolean,
): [boolean, Dispatch<SetStateAction<boolean>>] {
  const [playing, setPlaying] = useState(
    initialPlaying && !isReducedMotionPreferred(),
  );
  useEffect(function pauseOnReducedMotionPreference() {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const pauseForPreference = () => {
      if (preference.matches) {
        setPlaying(false);
      }
    };
    preference.addEventListener("change", pauseForPreference);
    return () => {
      return preference.removeEventListener("change", pauseForPreference);
    };
  }, []);
  return [playing, setPlaying];
}

/**
 * Renders `PreviewMotionCanvas` and `PreviewPlaybackControls` with local
 * per-frame playback state. Used by `PreviewDialogContent` so 30fps animation
 * ticks stay isolated from `MotionPreviewTabs` instead of re-rendering tabs.
 */
export function PreviewMotionStage({
  fitState,
  initialPlaying,
  loopFrames,
  usage,
  capabilityIssues,
  capabilityFixes,
  proposedFixes,
  onApplyFix,
}: Readonly<Props>): ReactNode {
  const [playing, setPlaying] = usePlayingUnlessReducedMotion(initialPlaying);
  const [frame, setFrame] = useFrames({
    active: playing,
    length: loopFrames,
  });
  return (
    <>
      <PreviewMotionCanvas
        fitState={fitState}
        frame={frame}
        usage={usage}
        capabilityIssues={capabilityIssues}
        capabilityFixes={capabilityFixes}
        proposedFixes={proposedFixes}
        onApplyFix={onApplyFix}
      />
      <PreviewPlaybackControls
        playing={playing}
        setPlaying={setPlaying}
        frame={frame}
        setFrame={setFrame}
        loopFrames={loopFrames}
      />
    </>
  );
}
