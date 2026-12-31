import { makeIdLookupMap } from "@avandar/utils";
import avandarDaylightTheme from "../../../themes/avandar-daylight.theme.json";
import avandarNightTheme from "../../../themes/avandar-night.theme.json";
import avandarTheme from "../../../themes/avandar.theme.json";
import classicTheme from "../../../themes/classic.theme.json";
import figtreeStudioTheme from "../../../themes/figtree-studio.theme.json";
import folioTheme from "../../../themes/folio.theme.json";
import interStudioTheme from "../../../themes/inter-studio.theme.json";
import meridianTheme from "../../../themes/meridian.theme.json";
import soundingsTheme from "../../../themes/soundings.theme.json";
import starterTheme from "../../../themes/starter.theme.json";
import { VideoThemeSchemas } from "../VideoThemeSchemas/VideoThemeSchemas";
import type {
  VideoThemeDocument,
  VideoThemeLibrary,
  VideoThemeSource,
} from "../videoTheme.types";

/** The ordinary Atlas themes in their display order, shared by its menus. */
export const ATLAS_PRESET_THEME_IDS = [
  "avandar-daylight",
  "avandar-night",
  "folio",
  "soundings",
  "meridian",
] as const;

/** Ids of the themes bundled with the producer. They are read-only. */
export const BUILT_IN_VIDEO_THEME_IDS = [
  "classic",
  "avandar",
  "starter",
  "figtree-studio",
  "inter-studio",
  ...ATLAS_PRESET_THEME_IDS,
] as const;

/**
 * Bundled built-in themes by id, validated at load. Every render can resolve
 * these without a server, for example a Remotion Studio preview or a stock
 * card rendered outside any theme provider.
 */
export const BUILT_IN_VIDEO_THEMES: VideoThemeLibrary = makeIdLookupMap(
  [
    classicTheme,
    avandarTheme,
    starterTheme,
    figtreeStudioTheme,
    interStudioTheme,
    avandarDaylightTheme,
    avandarNightTheme,
    folioTheme,
    soundingsTheme,
    meridianTheme,
  ].map(VideoThemeSchemas.parseVideoThemeDocument),
);

/** `classic` from the built-in library: the theme of anything left unthemed. */
export const DEFAULT_VIDEO_THEME_SOURCE: VideoThemeSource = {
  library: BUILT_IN_VIDEO_THEMES,
  themeId: "classic",
};

/**
 * A library of the built-in themes plus custom ones, such as themes read
 * from `themes/` or an unsaved copy in the editor. A custom theme cannot
 * replace a built-in id.
 */
export function makeVideoThemeLibraryFromDocuments(
  documents: readonly VideoThemeDocument[],
): VideoThemeLibrary {
  return makeIdLookupMap([
    ...BUILT_IN_VIDEO_THEMES.values(),
    ...documents.filter((document) => {
      return !BUILT_IN_VIDEO_THEMES.has(document.id);
    }),
  ]);
}
