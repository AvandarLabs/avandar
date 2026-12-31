import { Badge, Group } from "@mantine/core";
import { AtlasSelect } from "../../gallery/AtlasSelect/AtlasSelect";
import { ATLAS_PRESET_THEME_IDS } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { makeAtlasThemeChoicesFromThemes } from "../makeAtlasThemeChoicesFromThemes/makeAtlasThemeChoicesFromThemes";
import type { ThemeSummary } from "../ThemeApi/ThemeApi";
import type { ReactNode } from "react";

type Props = Readonly<{
  themes: readonly ThemeSummary[];
  themeId: string;
  label?: string;
  isDirty?: boolean;
  isDisabled: boolean;
  onSelectTheme: (themeId: string) => void;
}>;

/** Selects the active Atlas theme from the gallery header or the editor. */
export function ThemePicker({
  themes,
  themeId,
  label: pickerLabel,
  isDirty,
  isDisabled,
  onSelectTheme,
}: Props): ReactNode {
  return (
    <Group gap="xs" wrap="nowrap">
      <AtlasSelect
        aria-label={pickerLabel === undefined ? "Theme" : undefined}
        label={pickerLabel}
        data={makeAtlasThemeChoicesFromThemes(themes, themeId).map(
          ({ id, label, builtIn }) => {
            const isPreset = (
              ATLAS_PRESET_THEME_IDS as readonly string[]
            ).includes(id);
            const kind = isPreset ? "built-in" : "legacy";
            return {
              value: id,
              label: builtIn ? `${label} (${kind})` : label,
            };
          },
        )}
        value={themeId}
        disabled={isDisabled}
        onOptionSubmit={(id) => {
          if (id === themeId) {
            onSelectTheme(id);
          }
        }}
        onChange={(id) => {
          return id && onSelectTheme(id);
        }}
      />
      {isDirty ? (
        <Badge size="sm" variant="light">
          {"Unsaved changes"}
        </Badge>
      ) : null}
    </Group>
  );
}
