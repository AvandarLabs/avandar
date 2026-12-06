import { useCallback, useMemo, type ReactNode } from "react";
import { FontHostProvider } from "../../textMetrics/loading/FontHostProvider";
import { makeResolvedVideoThemeFromLibrary } from "../../videoTheme/makeResolvedVideoThemeFromLibrary/makeResolvedVideoThemeFromLibrary";
import { VideoThemeContext } from "../../videoTheme/videoThemeHelpers";
import { useDraftTheme } from "../../videoThemeEditor/DraftThemeResolution/useDraftTheme";
import { useValidThemeDraft } from "../../videoThemeEditor/DraftThemeResolution/useValidThemeDraft";
import { makeThemeJsonFromDraft } from "../../videoThemeEditor/makeThemeJsonFromDraft/makeThemeJsonFromDraft";
import {
  useVideoThemeDraft,
  type VideoThemeDraftState,
} from "../../videoThemeEditor/useVideoThemeDraft/useVideoThemeDraft";
import { copyTextToClipboard } from "../copyTextToClipboard";
import { GalleryVideoThemeContext } from "./GalleryVideoThemeContext";
import type { FontHostConfig } from "../../textMetrics/loading/fontReadiness.types";
import type { GalleryVideoThemeValue } from "./GalleryVideoThemeContext";

type Props = {
  children: ReactNode;
};
const THEME_SCOPE = { kind: "theme" } as const;
const GALLERY_FONT_HOST: Readonly<FontHostConfig> = {
  mode: "browser",
  urlForAsset: (asset) => {
    return `/${asset.publicPath}`;
  },
  loadBundledLegacyFonts: true,
};
/** Copies the active theme and its draft as the JSON a save would write. */
function useCopyThemeJson(state: VideoThemeDraftState): () => Promise<void> {
  const { library, themeId, draft, setCopyStatus } = state;
  return useCallback(async () => {
    const json = makeThemeJsonFromDraft({ library, themeId, draft });
    if (json === undefined) {
      return;
    }
    try {
      await copyTextToClipboard({
        value: json,
        label: "Theme JSON",
      });
      setCopyStatus("copied");
    } catch {
      setCopyStatus("failed");
    }
  }, [library, themeId, draft, setCopyStatus]);
}
/**
 * The video context for the saved theme: the theme as it is saved, with the
 * library and theme ID it came from. Its identity changes only when the saved
 * theme does.
 */
function useSavedVideoContext(
  options: Pick<VideoThemeDraftState, "library" | "themeId">,
) {
  const { library, themeId } = options;
  const savedTheme = useMemo(() => {
    return makeResolvedVideoThemeFromLibrary({
      library,
      themeId,
    });
  }, [library, themeId]);
  return useMemo(() => {
    return { theme: savedTheme, source: { library, themeId } };
  }, [savedTheme, library, themeId]);
}
/**
 * Owns the one theme draft every Atlas modal edits, and makes the saved
 * active theme the ambient video theme source. It sets no Mantine theme:
 * each preview gets its own `GalleryItemTheme`, so the gallery chrome never
 * picks up video tokens. Wrap the Motions, Compositions, Sample films, and
 * Helpers sections in it. Its value keeps its identity until the draft state
 * or the resolved draft changes, so consumers skip unrelated renders.
 */
export function GalleryVideoTheme({ children }: Readonly<Props>): ReactNode {
  const state = useVideoThemeDraft();
  const { library, themeId, draft } = state;
  const draftTheme = useDraftTheme({
    library,
    themeId,
    draft,
    scope: THEME_SCOPE,
  });
  const valid = useValidThemeDraft({ library, themeId, draft });
  const copyThemeJson = useCopyThemeJson(state);
  const videoContext = useSavedVideoContext({ library, themeId });
  const value = useMemo<GalleryVideoThemeValue>(() => {
    return {
      ...state,
      validDraft: valid.draft,
      galleryTheme: draftTheme.theme,
      hasIssues: !valid.isValid,
      draftIssueCount: valid.issues.length,
      draftIssues: valid.issues,
      draftIssueScope: valid.issueScope,
      copyThemeJson,
    };
  }, [
    state,
    valid.draft,
    valid.isValid,
    valid.issues,
    valid.issueScope,
    draftTheme.theme,
    copyThemeJson,
  ]);
  return (
    <FontHostProvider config={GALLERY_FONT_HOST}>
      <GalleryVideoThemeContext.Provider value={value}>
        <VideoThemeContext.Provider value={videoContext}>
          {children}
        </VideoThemeContext.Provider>
      </GalleryVideoThemeContext.Provider>
    </FontHostProvider>
  );
}
