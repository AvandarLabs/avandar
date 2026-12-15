import { type PlayerRef } from "@remotion/player";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import {
  continuityAppearanceSchema,
  createContinuityPlanFromOptions,
  type ContinuityAppearance,
} from "../continuity/continuityAppearance/continuityAppearance";
import { ContinuityThemePlans } from "../continuity/ContinuityThemePlans/ContinuityThemePlans";
import { StoryboardTimeline } from "../storyboard/schema/StoryboardTimeline";
import { VideoTokenUsageContext } from "../videoTheme/TokenUsage/TokenUsage";
import { useObservedTokenUsage } from "../videoThemeEditor/createObservedTokenUsage/useObservedTokenUsage";
import { CaptionToggle } from "./CaptionToggle";
import { LiveFilm } from "./LiveFilm";
import { LIVE_FILM_ID } from "./liveFilmId";
import { postToParentGallery } from "./postToParentGallery";
import { readSavedPlayback } from "./readSavedPlayback/readSavedPlayback";
import { useFilmControl } from "./useFilmControl";
import type { VideoThemeSnapshot } from "../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import type { Film } from "./showcase.types";

type Props = {
  film: Film;
};

type ContinuityShot = Extract<
  NonNullable<Film["plan"]>["shots"][number],
  {
    scene: "continuity";
  }
>;
const saved = readSavedPlayback({
  storage: sessionStorage,
  key: `film:${LIVE_FILM_ID}`,
});
let savePlayback = () => {};
window.addEventListener("message", (event) => {
  if (
    event.origin !== location.origin ||
    event.source !== window.parent ||
    event.data?.type !== "film-control" ||
    event.data.action !== "reload"
  ) {
    return;
  }
  try {
    savePlayback();
  } catch {
    // Storage can be unavailable in a restricted browser.
  }
  postToParentGallery({
    type: "film-reloading",
    requestId: event.data.requestId,
  });
  location.reload();
});

type UseFilmPlayerControlsOptions = {
  player: RefObject<PlayerRef | null>;
  state: ReturnType<typeof useLiveFilmState>;
  isContinuity: boolean;
  previewFrames: number;
  usedTokens: readonly string[];
};

function useFilmPlayerControls({
  player,
  state,
  isContinuity,
  previewFrames,
  usedTokens,
}: Readonly<UseFilmPlayerControlsOptions>): void {
  useSavedPlayback({
    player,
    state: { captions: state.captions, speed: state.speed, loop: state.loop },
  });
  useLiveFilmControl({
    player,
    isContinuity: isContinuity,
    state,
    previewFrames,
    usedTokens: usedTokens,
  });
}
function _findContinuityShot(film: Film): ContinuityShot | undefined {
  const shot = film.plan?.shots.find((candidate) => {
    return candidate.scene === "continuity";
  });
  return shot?.scene === "continuity" ? shot : undefined;
}
function _getInitialAppearance(
  shot: ContinuityShot | undefined,
): ContinuityAppearance {
  return continuityAppearanceSchema.parse(
    shot
      ? {
          cameraMotion: shot.props.cameraMotion,
          motionBlur: shot.props.motionBlur,
          annotations: shot.props.annotations,
        }
      : {},
  );
}
function _getInitialFrame(previewFrames: number): number {
  const fallbackFrame =
    LIVE_FILM_ID === "avandar-home" ? 490 : Math.min(100, previewFrames - 1);
  return Math.min(previewFrames - 1, saved?.frame ?? fallbackFrame);
}
function useSavedPlayback({
  player,
  state,
}: Readonly<{
  player: RefObject<PlayerRef | null>;
  state: Readonly<{
    captions: boolean;
    speed: number;
    loop: boolean;
  }>;
}>) {
  const { captions, speed, loop } = state;
  useEffect(() => {
    savePlayback = () => {
      return sessionStorage.setItem(
        `film:${LIVE_FILM_ID}`,
        JSON.stringify({
          frame: player.current?.getCurrentFrame() ?? 0,
          playing: player.current?.isPlaying() ?? false,
          captions,
          speed,
          loop,
        }),
      );
    };
  }, [player, captions, speed, loop]);
  useEffect(() => {
    const current = player.current;
    const play = () => {
      postToParentGallery({ type: "film-playing", id: LIVE_FILM_ID });
    };
    current?.addEventListener("play", play);
    return () => {
      current?.removeEventListener("play", play);
    };
  }, [player]);
}
/**
 * The live film's appearance, theme, and transport, seeded from the film and
 * the playback saved before a source reload.
 */
function useLiveFilmState({
  film,
  continuity,
}: Readonly<{
  film: Film;
  continuity: ContinuityShot | undefined;
}>) {
  const [appearance, setAppearance] = useState(() => {
    return _getInitialAppearance(continuity);
  });
  const [theme, setTheme] = useState<VideoThemeSnapshot | undefined>(
    film.theme,
  );
  const [captions, setCaptions] = useState(saved?.captions ?? true);
  const [speed, setSpeed] = useState(saved?.speed ?? 1);
  const [loop, setLoop] = useState(saved?.loop ?? false);
  return {
    appearance,
    setAppearance,
    theme,
    setTheme,
    captions,
    setCaptions,
    speed,
    setSpeed,
    loop,
    setLoop,
  };
}

type UsePreviewTimingOptions = {
  film: Film;
  appearance: ContinuityAppearance;
  theme: VideoThemeSnapshot | undefined;
  isContinuity: boolean;
};
/**
 * The plan the live film plays and its length. The plan stays unthemed, but
 * its frames are counted with the theme applied, because the theme's camera
 * preset can lengthen beats.
 */
function usePreviewTiming(options: UsePreviewTimingOptions) {
  const { film, appearance, theme, isContinuity } = options;
  const previewPlan = useMemo(
    // The film keeps its unthemed plan: FilmComposition applies the theme.
    () => {
      return film.plan && isContinuity
        ? createContinuityPlanFromOptions({
            plan: film.plan,
            raw: appearance,
          })
        : film.plan;
    },
    [film, appearance, isContinuity],
  );
  const previewFrames = useMemo(() => {
    return previewPlan
      ? StoryboardTimeline.durationInFrames(
          ContinuityThemePlans.fromVideoThemeSnapshot({
            plan: previewPlan,
            snapshot: theme,
            overrideIds: [film.id],
          }),
        )
      : film.frames;
  }, [previewPlan, theme, film.id, film.frames]);
  return { previewPlan, previewFrames };
}

type LiveFilmControlOptions = Readonly<{
  player: RefObject<PlayerRef | null>;
  isContinuity: boolean;
  state: ReturnType<typeof useLiveFilmState>;
  previewFrames: number;
  usedTokens: readonly string[];
}>;
/** Lets the embedding gallery drive this film's state through messages. */
function useLiveFilmControl(options: LiveFilmControlOptions) {
  const { state } = options;
  useFilmControl({
    id: LIVE_FILM_ID,
    player: options.player,
    isContinuity: options.isContinuity,
    appearance: state.appearance,
    captions: state.captions,
    speed: state.speed,
    loop: state.loop,
    previewFrames: options.previewFrames,
    usedTokens: options.usedTokens,
    onAppearance: (nextAppearance) => {
      state.setAppearance(nextAppearance);
      state.setCaptions(nextAppearance.captions);
    },
    onTheme: state.setTheme,
    onSpeed: state.setSpeed,
    onLoop: state.setLoop,
  });
}
/**
 * The embedded live preview: plays a film, follows the gallery's transport,
 * appearance, and theme messages, and reports the tokens its film reads.
 */
export function LiveFilmPlayer({ film }: Readonly<Props>): ReactNode {
  const player = useRef<PlayerRef>(null);
  const continuity = _findContinuityShot(film);
  const state = useLiveFilmState({
    film,
    continuity,
  });
  const { appearance, theme, captions, speed, loop } = state;
  const usage = useObservedTokenUsage();
  const { previewPlan, previewFrames } = usePreviewTiming({
    film,
    appearance,
    theme,
    isContinuity: Boolean(continuity),
  });
  useFilmPlayerControls({
    player,
    state,
    isContinuity: Boolean(continuity),
    previewFrames,
    usedTokens: usage.paths,
  });
  return (
    <div className="liveFilm">
      <VideoTokenUsageContext.Provider value={usage.report}>
        <LiveFilm
          film={{ ...film, theme, plan: previewPlan }}
          player={player}
          previewFrames={previewFrames}
          captions={captions}
          speed={speed}
          loop={loop}
          autoPlay={saved?.playing ?? false}
          initialFrame={_getInitialFrame(previewFrames)}
        />
      </VideoTokenUsageContext.Provider>
      {film.plan?.captions && !continuity ? (
        <CaptionToggle captions={captions} onChange={state.setCaptions} />
      ) : null}
    </div>
  );
}
