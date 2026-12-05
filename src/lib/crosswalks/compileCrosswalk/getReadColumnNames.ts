import { CrosswalkMapping } from "$/models/crosswalks/CrosswalkMapping/CrosswalkMapping";
import type { DraftFills } from "./compileCrosswalk.types";

/** Lowercased names of the dataset columns a layout's fills read. */
export function getReadColumnNames(fills: DraftFills): Set<string> {
  return new Set(
    fills.flatMap(([, fill]) => {
      if (fill.kind === "column") {
        return [fill.sourceColumn.toLowerCase()];
      }
      return fill.kind === "expression"
        ? CrosswalkMapping.getCombineColumnNames(fill.sql).map((name) => {
            return name.toLowerCase();
          })
        : [];
    }),
  );
}
