import { useCallback } from "react";
import { CustomScaleKeys } from "../CustomScaleKeys/CustomScaleKeys";
import { type TokenRow } from "../TokenRows/TokenRows.types";

/**
 * A row's visible name: the catalog label plus its scale key, distinguishing
 * classic Figtree's stage scope from studio primary and code font rows.
 */
export function useTokenRowLabel(): (row: TokenRow) => string {
  return useCallback((row: TokenRow) => {
    if (row.path === "atomic.fontFamily.figtree") {
      return `${row.definition.label} · Classic Figtree (stage)`;
    }
    return row.scaleKey === undefined
      ? row.definition.label
      : `${row.definition.label} · ${CustomScaleKeys.humanizeScaleKey(row.scaleKey)}`;
  }, []);
}
