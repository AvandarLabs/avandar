import { BUILT_IN_VIDEO_THEMES } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { ThemeDrafts, type ThemeDraft } from "../ThemeDrafts/ThemeDrafts";

/**
 * Whether a theme id names a bundled built-in theme and its draft holds edits.
 * Such a draft saves as a sparse theme that extends the built-in, and that new
 * theme does not inherit the built-in's per-item overrides.
 */
export function isBuiltInThemeDraft({
  themeId,
  draft,
}: Readonly<{ themeId: string; draft: ThemeDraft }>): boolean {
  return (
    BUILT_IN_VIDEO_THEMES.has(themeId) && !ThemeDrafts.isThemeDraftEmpty(draft)
  );
}
