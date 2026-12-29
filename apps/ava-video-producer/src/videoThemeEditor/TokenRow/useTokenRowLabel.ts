import { useCallback } from "react";
import { CustomScaleKeys } from "../CustomScaleKeys/CustomScaleKeys";
import { type TokenRow } from "../TokenRows/TokenRows.types";

const CLASSIC_FONT_ROW_LABELS: Readonly<Record<string, string>> = {
  "atomic.fontFamily.arial": "Animation text (main)",
  "atomic.fontFamily.courier": "Animation labels & code",
  "atomic.fontFamily.figtree": "Full-video titles & captions",
  "atomic.fontFamily.systemMono": "Full-video commands & code",
};

/**
 * A row's visible name: the catalog label plus its scale key, distinguishing
 * classic graphic and stage font rows from studio primary and code font rows.
 */
export function useTokenRowLabel(): (row: TokenRow) => string {
  return useCallback((row: TokenRow) => {
    const classicLabel = CLASSIC_FONT_ROW_LABELS[row.path];
    if (classicLabel) {
      return `${row.definition.label} · ${classicLabel}`;
    }
    return row.scaleKey === undefined
      ? row.definition.label
      : `${row.definition.label} · ${CustomScaleKeys.humanizeScaleKey(row.scaleKey)}`;
  }, []);
}
