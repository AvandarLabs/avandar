import { prop } from "@avandar/utils";
import {
  ATLAS_PRESET_THEME_IDS,
  BUILT_IN_VIDEO_THEMES,
} from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import type { ThemeSummary } from "../ThemeApi/ThemeApi";

/** Lists the bundled, custom and selected legacy themes for ThemePicker. */
export function makeAtlasThemeChoicesFromThemes(
  themes: readonly ThemeSummary[],
  themeId: string,
): ThemeSummary[] {
  const choices: ThemeSummary[] = ATLAS_PRESET_THEME_IDS.map((id) => {
    const document = BUILT_IN_VIDEO_THEMES.get(id)!;
    return { id, label: document.label, builtIn: true };
  });
  const seen = new Set(choices.map(prop("id")));
  themes.forEach((theme) => {
    if (!BUILT_IN_VIDEO_THEMES.has(theme.id) && !seen.has(theme.id)) {
      choices.push(theme);
      seen.add(theme.id);
    }
  });
  const legacy = BUILT_IN_VIDEO_THEMES.get(themeId);
  if (legacy && !seen.has(themeId)) {
    choices.push({ id: legacy.id, label: legacy.label, builtIn: true });
  }
  return choices;
}
