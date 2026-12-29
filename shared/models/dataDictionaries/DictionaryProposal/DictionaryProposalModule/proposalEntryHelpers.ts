import { ColumnProfile } from "$/models/dataDictionaries/ColumnProfile/ColumnProfile.ts";
import type {
  DictionaryProposalEntry,
  DictionaryProposalT,
} from "$/models/dataDictionaries/DictionaryProposal/DictionaryProposal.types.ts";
import type { Dataset } from "$/models/datasets/Dataset/Dataset.ts";

/** A listed value merged across columns, with the key it compares by. */
type ValueSeen = ColumnProfile.Value & { key: string };

/** An entry's certain columns, then its guessed ones. */
export function getColumns(
  entry: Readonly<DictionaryProposalEntry>,
): ColumnProfile.T[] {
  return [...entry.columns, ...entry.suggestedColumns];
}

/** An entry's column names, each once, in the order they were read. */
export function getColumnNames(
  entry: Readonly<DictionaryProposalEntry>,
): string[] {
  return [
    ...new Set(
      getColumns(entry).map((column) => {
        return column.columnName;
      }),
    ),
  ];
}

/** Each of an entry's column names with the datasets it comes from. */
export function getColumnSources(
  entry: Readonly<DictionaryProposalEntry>,
): Array<{ columnName: string; datasetNames: string[] }> {
  const sources = new Map<string, string[]>();
  getColumns(entry).forEach((column) => {
    const datasetNames = sources.get(column.columnName) ?? [];
    sources.set(column.columnName, [...datasetNames, column.datasetName]);
  });
  return [...sources.entries()].map(([columnName, datasetNames]) => {
    return { columnName, datasetNames };
  });
}

/** Every dataset a proposal was learned from, each once. */
export function getDatasetIds(
  proposal: Readonly<DictionaryProposalT>,
): Dataset.Id[] {
  const datasetIds = proposal.entries.flatMap((entry) => {
    return getColumns(entry).map((column) => {
      return column.datasetId;
    });
  });
  return [...new Set(datasetIds)];
}

function _getBiggestSlot(slots: readonly ValueSeen[]): ValueSeen | undefined {
  return [...slots].sort((slotA, slotB) => {
    if (slotA.rowCount !== slotB.rowCount) {
      return slotB.rowCount - slotA.rowCount;
    }
    return slotA.value < slotB.value ? -1 : slotA.value > slotB.value ? 1 : 0;
  })[0];
}

/**
 * Adds one column's values to `seen`. A value joins one from another column
 * with the same comparison key, the same spelling first, so `01` and `1`
 * merge across columns. Two values of one column never merge with each
 * other unless their trimmed spellings are the same.
 */
function _addColumnValues({
  seen,
  values,
}: {
  seen: ValueSeen[];
  values: readonly ColumnProfile.Value[];
}): void {
  const takenByColumn = new Set<ValueSeen>();
  values.forEach((item) => {
    const value = item.value.trim();
    const key = ColumnProfile.getComparisonKey(value);
    const candidates = seen.filter((slot) => {
      return (
        slot.key === key && (slot.value === value || !takenByColumn.has(slot))
      );
    });
    // The same spelling first, else the spelling with the most rows so far,
    // else the first by text, so the choice never rests on listing order.
    const slot =
      candidates.find((candidate) => {
        return candidate.value === value;
      }) ?? _getBiggestSlot(candidates);
    if (slot) {
      slot.rowCount += item.rowCount;
      takenByColumn.add(slot);
    } else {
      const added = { key, value, rowCount: item.rowCount };
      seen.push(added);
      takenByColumn.add(added);
    }
  });
}

/**
 * An entry's listed values across its columns, most rows first. Codes
 * such as `01` and `1` merge across columns but stay apart within one.
 */
export function getValuesSeen(
  entry: Readonly<DictionaryProposalEntry>,
): ColumnProfile.Value[] {
  const seen: ValueSeen[] = [];
  getColumns(entry).forEach((column) => {
    _addColumnValues({ seen, values: column.values ?? [] });
  });
  return seen
    .sort((itemA, itemB) => {
      return itemB.rowCount - itemA.rowCount;
    })
    .map(({ value, rowCount }) => {
      return { value, rowCount };
    });
}

/** The lowest and highest value across an entry's number columns. */
export function getNumberRange(
  entry: Readonly<DictionaryProposalEntry>,
): { min: number; max: number } | undefined {
  const ranges = getColumns(entry).flatMap((column) => {
    return column.numberRange ? [column.numberRange] : [];
  });
  if (ranges.length === 0) {
    return undefined;
  }
  return {
    min: Math.min(
      ...ranges.map((range) => {
        return range.min;
      }),
    ),
    max: Math.max(
      ...ranges.map((range) => {
        return range.max;
      }),
    ),
  };
}
