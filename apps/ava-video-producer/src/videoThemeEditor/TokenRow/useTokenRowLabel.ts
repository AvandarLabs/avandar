import { useCallback } from "react";
import { CustomScaleKeys } from "../CustomScaleKeys/CustomScaleKeys";
import { type TokenRow } from "../TokenRows/TokenRows.types";

const CLASSIC_FONT_ROW_LABELS: Readonly<Record<string, string>> = {
  "atomic.fontFamily.arial": "Classic Arial (graphic)",
  "atomic.fontFamily.courier": "Classic Courier (graphic)",
  "atomic.fontFamily.figtree": "Classic Figtree (stage)",
  "atomic.fontFamily.systemMono": "Classic System Mono (stage)",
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
