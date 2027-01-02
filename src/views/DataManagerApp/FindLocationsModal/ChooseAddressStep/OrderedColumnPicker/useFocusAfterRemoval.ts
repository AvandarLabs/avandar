import { useId } from "@mantine/hooks";
import { useLayoutEffect, useRef } from "react";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";

/** The element IDs to render, and the move of focus between them. */
export type FocusAfterRemoval = {
  /** For the select that adds a column. */
  addColumnId: string;

  /** For each column's Remove button. */
  getRemoveButtonId: (columnId: DatasetColumn.Id) => string;

  /** Call it with the list as it is, right before removing a column. */
  onBeforeRemove: (
    options: Readonly<{
      index: number;
      selectedColumnIds: readonly DatasetColumn.Id[];
    }>,
  ) => void;
};

/**
 * Keeps keyboard focus in the address columns when one is removed along with
 * the button just pressed. Focus goes to the next column's Remove button,
 * else the previous one's, else the select that adds a column.
 */
export function useFocusAfterRemoval(): FocusAfterRemoval {
  const addColumnId = useId();
  const removeButtonIdPrefix = useId();
  const nextFocusIdRef = useRef<string | undefined>(undefined);
  // Runs after every draw, because the select can only take focus once the
  // removed column is back among its options.
  useLayoutEffect(() => {
    const nextFocusId = nextFocusIdRef.current;
    nextFocusIdRef.current = undefined;
    if (nextFocusId !== undefined) {
      document.getElementById(nextFocusId)?.focus();
    }
  });
  const getRemoveButtonId = (columnId: DatasetColumn.Id): string => {
    return `${removeButtonIdPrefix}-${columnId}`;
  };
  return {
    addColumnId,
    getRemoveButtonId,
    onBeforeRemove: ({ index, selectedColumnIds }) => {
      const neighborId =
        selectedColumnIds[index + 1] ?? selectedColumnIds[index - 1];
      nextFocusIdRef.current =
        neighborId === undefined ? addColumnId : getRemoveButtonId(neighborId);
    },
  };
}
