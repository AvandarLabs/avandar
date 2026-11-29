import { AtlasSelect } from "../../gallery/AtlasSelect/AtlasSelect";
import {
  VideoFonts,
  type VideoFontId,
} from "../../videoTheme/videoFontRegistry/VideoFonts";
import { useRowHasIssue } from "../RowIssueContext/RowIssueContext";
import { useTokenEditor } from "../TokenEditorContext";
import { getFontPickerOptionsFromRegistry } from "./getFontPickerOptionsFromRegistry";
import type { TokenRow } from "../TokenRows/TokenRows.types";
import type { ValueControlProps } from "./valueControl.types";
import type { ReactNode } from "react";

type Props = ValueControlProps;

function _getThemeFontIdsFromRows(rows: readonly TokenRow[]): VideoFontId[] {
  return rows.flatMap((row) => {
    if (
      !row.path.startsWith("atomic.fontFamily.") ||
      typeof row.resolved !== "string" ||
      !VideoFonts.isVideoFontId(row.resolved)
    ) {
      return [];
    }
    return [row.resolved];
  });
}

/**
 * A font token picker derived from admitted registry families, exact weights,
 * and figure features, clearly separating classic Figtree from measured faces.
 */
export function FontValueControl({
  label,
  definition,
  value,
  onChange,
}: Readonly<Props>): ReactNode {
  const hasIssue = useRowHasIssue();
  const { rows } = useTokenEditor();
  const currentValue = String(value);
  const data = getFontPickerOptionsFromRegistry({
    kind: definition.kind === "fontStack" ? "fontStack" : "fontFamily",
    themeFontIds: _getThemeFontIdsFromRows(rows),
    currentValue,
  }).map((option) => {
    return { value: option.value, label: option.label };
  });
  return (
    <AtlasSelect
      aria-label={label}
      error={hasIssue}
      data={data}
      value={currentValue}
      onChange={(selectedOption) => {
        return selectedOption && onChange(selectedOption);
      }}
    />
  );
}
