import { prop } from "@avandar/utils";
import { ColumnConversion } from "$/models/dataDictionaries/ColumnConversion/ColumnConversion";
import { toValueKey } from "@/views/DataManagerApp/ApplyDictionariesView/applyDictionariesReducer/applyDictionariesReducer";
import { buildAddedPairs } from "@/views/DataManagerApp/ApplyDictionariesView/applyInputs/applyInputs";
import type { DataDictionaryCodeList } from "$/models/dataDictionaries/DataDictionaryCodeList/DataDictionaryCodeList";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type {
  ApplyDictionariesState,
  ColumnPick,
} from "@/views/DataManagerApp/ApplyDictionariesView/applyDictionariesReducer/applyDictionariesReducer";
import type { UnmatchedValue } from "@/views/DataManagerApp/ApplyDictionariesView/applyInputs/applyInputs";

/** One value to resolve, with its column and how that column is applied. */
export type UnmatchedRow = {
  column: DatasetColumn.T;
  pick: ColumnPick;
  codeList: DataDictionaryCodeList.T;
  item: UnmatchedValue;
  /** The value is a code already in the list, with a blank label. */
  isInListWithoutLabel: boolean;
  /**
   * The column encodes to whole numbers and the value is not one, so the
   * conversion empties it: it cannot be kept as it is.
   */
  cannotStayAsText: boolean;
};

/** A whole number as the conversion's `TRY_CAST` to `BIGINT` reads it. */
const WHOLE_NUMBER = /^ *-?[0-9]{1,18} *$/;

function _cannotStayAsText({
  item,
  pick,
  pairs,
}: {
  item: UnmatchedValue;
  pick: ColumnPick;
  pairs: readonly DataDictionaryCodeList.Pair[];
}): boolean {
  const outputDataType = ColumnConversion.getOutputDataType({
    direction: pick.direction,
    pairs: [...pairs],
  });
  return (
    pick.mode === "convert" &&
    outputDataType === "bigint" &&
    !WHOLE_NUMBER.test(item.value)
  );
}

function _isInListWithoutLabel({
  item,
  pick,
  codeList,
}: {
  item: UnmatchedValue;
  pick: ColumnPick;
  codeList: DataDictionaryCodeList.T;
}): boolean {
  return (
    pick.direction === "decode" &&
    codeList.pairs.some((pair) => {
      return (
        toValueKey(pair.code) === item.valueKey && pair.label.trim() === ""
      );
    })
  );
}

/**
 * One value per value key: values that differ only in case or surrounding
 * spaces share a resolution, so their rows are summed and the most common
 * spelling is the one shown. Keys keep the order they first appear in.
 */
export function mergeByValueKey(
  items: readonly UnmatchedValue[],
): UnmatchedValue[] {
  const merged = new Map<string, { item: UnmatchedValue; topCount: number }>();
  items.forEach((item) => {
    const found = merged.get(item.valueKey);
    if (!found) {
      merged.set(item.valueKey, { item: { ...item }, topCount: item.rowCount });
      return;
    }
    const isMoreCommon = item.rowCount > found.topCount;
    merged.set(item.valueKey, {
      item: {
        value: isMoreCommon ? item.value : found.item.value,
        valueKey: item.valueKey,
        rowCount: found.item.rowCount + item.rowCount,
      },
      topCount: isMoreCommon ? item.rowCount : found.topCount,
    });
  });
  return [...merged.values()].map(prop("item"));
}

/**
 * Each code list's pairs once saving adds what Add to list adds, by code
 * list id, so a pending added code counts toward the column's output type.
 */
function _getPairsWithAdded(
  options: Parameters<typeof buildAddedPairs>[0] &
    Readonly<{ codeLists: ReadonlyMap<string, DataDictionaryCodeList.T> }>,
): Map<string, DataDictionaryCodeList.Pair[]> {
  const pairsByListId = new Map<string, DataDictionaryCodeList.Pair[]>(
    [...options.codeLists.values()].map((codeList) => {
      return [codeList.id, [...codeList.pairs]];
    }),
  );
  buildAddedPairs(options).forEach((added) => {
    pairsByListId.get(added.codeListId)?.push({
      code: added.code,
      label: added.label,
      acceptedSpellings: [],
      isMissing: false,
    });
  });
  return pairsByListId;
}

type BuildUnmatchedRowsOptions = {
  columns: readonly DatasetColumn.T[];
  picks: Readonly<Record<string, ColumnPick>>;
  resolutions: ApplyDictionariesState["resolutions"];
  codeLists: ReadonlyMap<string, DataDictionaryCodeList.T>;
  unmatchedByColumnId: ReadonlyMap<string, readonly UnmatchedValue[]>;
};

/**
 * The Unmatched values step's rows, in the dataset's column order: values
 * of converted columns, and values of reference columns, which have no
 * label to show. Whether a value can stay as text counts the codes pending
 * Add to list resolutions would add.
 */
export function buildUnmatchedRows(
  options: Readonly<BuildUnmatchedRowsOptions>,
): { converted: UnmatchedRow[]; reference: UnmatchedRow[] } {
  const pairsByListId = _getPairsWithAdded(options);
  const rows = options.columns.flatMap((column) => {
    const pick = options.picks[column.id];
    const codeList = pick?.codeListId
      ? options.codeLists.get(pick.codeListId)
      : undefined;
    if (!pick || !codeList) {
      return [];
    }
    const items = mergeByValueKey(
      options.unmatchedByColumnId.get(column.id) ?? [],
    );
    return items.map((item) => {
      return {
        column,
        pick,
        codeList,
        item,
        isInListWithoutLabel: _isInListWithoutLabel({ item, pick, codeList }),
        cannotStayAsText: _cannotStayAsText({
          item,
          pick,
          pairs: pairsByListId.get(codeList.id) ?? codeList.pairs,
        }),
      };
    });
  });
  return {
    converted: rows.filter((row) => {
      return row.pick.mode === "convert";
    }),
    reference: rows.filter((row) => {
      return row.pick.mode === "reference";
    }),
  };
}
