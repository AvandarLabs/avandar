import { Badge, Group } from "@mantine/core";
import { ATLAS_PRESET_THEME_IDS } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { getAtlasThemeChoices } from "../getAtlasThemeChoices/getAtlasThemeChoices";
import { AtlasSelect } from "../../gallery/AtlasSelect/AtlasSelect";
import type { ThemeSummary } from "../ThemeApi/ThemeApi";
import type { ReactNode } from "react";

type Props = Readonly<{
  themes: readonly ThemeSummary[];
  themeId: string;
  isDirty: boolean;
  isDisabled: boolean;
  onSelectTheme: (themeId: string) => void;
}>;

/** The theme select, with an unsaved-changes badge beside it. */
export function ThemePicker({
  themes,
  themeId,
  isDirty,
  isDisabled,
  onSelectTheme,
}: Props): ReactNode {
  return (
    <Group gap="xs" wrap="nowrap">
      <AtlasSelect
        aria-label="Theme"
        data={getAtlasThemeChoices(themes, themeId).map(
          ({ id, label, builtIn }) => {
            const isPreset = (ATLAS_PRESET_THEME_IDS as readonly string[])
              .includes(id);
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
