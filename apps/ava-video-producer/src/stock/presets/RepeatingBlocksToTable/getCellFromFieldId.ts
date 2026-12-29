import { propEq } from "@avandar/utils";
import type { Input } from "./RepeatingBlocksToTable.schema";

/** What a section says about one field, and where its cells hold it. */
export type FieldCell = {
  /** The place in the section's own cells, whatever their order is. */
  cellIndex: number;
  /** What is shown: the section's words, or those for a missing value. */
  text: string;
  isMissing: boolean;
  /** The authored field the shown words come from. */
  fieldPath: Array<string | number>;
};

/**
 * Finds what a section says about a field. A value belongs to a column by the
 * field's ID alone, never by its place in the section.
 */
export function getCellFromFieldId({
  input: { blocks, missingLabel },
  blockIndex,
  fieldId,
}: Readonly<{
  input: Input;
  blockIndex: number;
  fieldId: string;
}>): FieldCell {
  const { cells } = blocks[blockIndex];
  const cellIndex = cells.findIndex(propEq("fieldId", fieldId));
  if (cellIndex < 0) {
    throw new Error(`Missing block cell for field: ${fieldId}`);
  }
  const { text } = cells[cellIndex];
  return {
    cellIndex,
    text: text ?? missingLabel,
    isMissing: text === null,
    fieldPath:
      text === null
        ? ["missingLabel"]
        : ["blocks", blockIndex, "cells", cellIndex, "text"],
  };
}
