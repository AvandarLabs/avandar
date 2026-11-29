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
import type { useObservedTokenUsage } from "../../../../videoThemeEditor/createObservedTokenUsage/useObservedTokenUsage";
import type { StockPreviewFitState } from "../useStockPreviewFitState";

type Props = {
  fitState: StockPreviewFitState;
  initialPlaying: boolean;
  loopFrames: number;
  usage: ReturnType<typeof useObservedTokenUsage>;
};

function usePlayingUnlessReducedMotion(
  initialPlaying: boolean,
): readonly [boolean, Dispatch<SetStateAction<boolean>>] {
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
  return [playing, setPlaying] as const;
}

/**
 * Isolates per-frame playback state from the token editor sidebar so 30fps
 * animation ticks never re-render the sidebar controls.
 */
export function PreviewMotionStage({
  fitState,
  initialPlaying,
  loopFrames,
  usage,
}: Readonly<Props>): ReactNode {
  const [playing, setPlaying] = usePlayingUnlessReducedMotion(initialPlaying);
  const [frame, setFrame] = useFrames({
    active: playing,
    length: loopFrames,
  });
  return (
    <>
      <PreviewMotionCanvas fitState={fitState} frame={frame} usage={usage} />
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
