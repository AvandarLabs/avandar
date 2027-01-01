import { makeArrayWithLength } from "@avandar/utils";

/** Largest number of rows or columns a saved Puck layout can show. */
export const LEGACY_LAYOUT_LIMIT = 12;

/** Bounds a saved Puck grid dimension using its renderer's default. */
export function clampLayoutCount(options: {
  value: unknown;
  fallback: number;
}): number {
  const { value, fallback } = options;
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return fallback;
  }

  return Math.min(LEGACY_LAYOUT_LIMIT, Math.max(1, Math.round(value)));
}

function _clampSpanWithinColumns(options: {
  value: unknown;
  numColumns: number;
}): number {
  const { value, numColumns } = options;
  const fallback = Math.min(6, numColumns);
  // The legacy renderer rounds spans before checking if they are finite.
  try {
    const span = Math.round(Number(value ?? 1));
    return Number.isFinite(span)
      ? Math.min(numColumns, Math.max(1, span))
      : fallback;
  } catch {
    return fallback;
  }
}

/**
 * Gives the spans of the columns the Puck Columns block renders, in order.
 * Conversion uses these for widths and to find slots that were never shown.
 */
export function getVisibleColumns(
  props: Readonly<Record<string, unknown>>,
): number[] {
  const numColumns = clampLayoutCount({ value: props.numColumns, fallback: 2 });
  const leftSpan = _clampSpanWithinColumns({
    value: props.leftSpan,
    numColumns,
  });
  const rightSpan = Math.min(
    _clampSpanWithinColumns({ value: props.rightSpan, numColumns }),
    numColumns - leftSpan + 1,
  );
  const visibleCount = numColumns - leftSpan - rightSpan + 2;
  if (visibleCount === 1) {
    return [numColumns];
  }

  return makeArrayWithLength(visibleCount).map((index) => {
    if (index === 0) {
      return leftSpan;
    }
    return index === visibleCount - 1 ? rightSpan : 1;
  });
}
