import type { CrosswalkColumn } from "$/models/crosswalks/CrosswalkColumn/CrosswalkColumn.ts";
import type { CrosswalkMapping } from "$/models/crosswalks/CrosswalkMapping/CrosswalkMapping.ts";
import type {
  CrosswalkMatchT,
  CrosswalkMatchTarget,
  CrosswalkPrefill,
} from "$/models/crosswalks/CrosswalkMatch/CrosswalkMatch.types.ts";
import type { ColumnProfile } from "$/models/dataDictionaries/ColumnProfile/ColumnProfile.ts";
import type { DataDictionaryCodeList } from "$/models/dataDictionaries/DataDictionaryCodeList/DataDictionaryCodeList.ts";
import type { DataDictionaryEntry } from "$/models/dataDictionaries/DataDictionaryEntry/DataDictionaryEntry.ts";
import type { DictionaryMatch } from "$/models/dataDictionaries/DictionaryMatch/DictionaryMatch.ts";
import type { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType.ts";

/** One column fill carried over from a similar layout. */
export type CarriedFill = {
  columnId: CrosswalkColumn.Id;
  fill: CrosswalkMapping.Fill;
};

/** A column of the combined dataset, as prefilling reads it. */
export type PrefillColumn = {
  id: CrosswalkColumn.Id;
  entryId: DataDictionaryEntry.Id | undefined;
  dataType: AvaDataType.T;
};

/** Options passed to `prefillLayout`. */
export type PrefillLayoutOptions = Readonly<{
  columns: readonly PrefillColumn[];
  targets: readonly CrosswalkMatchTarget[];
  sources: readonly ColumnProfile.T[];
  carriedOver?: readonly CarriedFill[];
  entriesById: ReadonlyMap<string, DictionaryMatch.Entry>;
  dateFormatsBySourceColumn?: ReadonlyMap<string, string>;
}>;

/** Matching and conversion callbacks injected from `CrosswalkMatchModule`. */
export type PrefillLayoutHelpers = Readonly<{
  matchLayoutColumns: (
    options: Readonly<{
      targets: readonly CrosswalkMatchTarget[];
      sources: readonly ColumnProfile.T[];
    }>,
  ) => CrosswalkMatchT[];
  chooseCodeList: (
    options: Readonly<{
      profile: ColumnProfile.T;
      entry: DictionaryMatch.Entry;
    }>,
  ) =>
    | {
        codeListId: DataDictionaryCodeList.Id;
        holdsLabels: boolean;
        coverage: number | undefined;
      }
    | undefined;
  suggestConvert: (
    options: Readonly<{
      source: ColumnProfile.T;
      target: ColumnProfile.T;
      targetDataType: AvaDataType.T;
      dateFormat: string | undefined;
    }>,
  ) => CrosswalkMapping.Convert | undefined;
}>;

type ToMatchedFillOptions = {
  column: PrefillColumn;
  source: ColumnProfile.T;
  target: ColumnProfile.T;
  entriesById: ReadonlyMap<string, DictionaryMatch.Entry>;
  dateFormat: string | undefined;
  helpers: PrefillLayoutHelpers;
};

function _toMatchedFill(
  options: Readonly<ToMatchedFillOptions>,
): CrosswalkMapping.Fill {
  const { column, source, helpers } = options;
  const entry =
    column.entryId === undefined
      ? undefined
      : options.entriesById.get(column.entryId);
  if (entry !== undefined) {
    const codeList = helpers.chooseCodeList({ profile: source, entry });
    return {
      kind: "column",
      sourceColumn: source.columnName,
      convert: undefined,
      codeListId: codeList?.codeListId,
      holdsLabels: codeList?.holdsLabels ?? false,
    };
  }
  return {
    kind: "column",
    sourceColumn: source.columnName,
    convert: helpers.suggestConvert({
      source,
      target: options.target,
      targetDataType: column.dataType,
      dateFormat: options.dateFormat,
    }),
    codeListId: undefined,
    holdsLabels: false,
  };
}

function _toCarriedPrefill(item: CarriedFill): CrosswalkPrefill {
  return {
    columnId: item.columnId,
    fill: item.fill,
    status: "suggested",
    confidence: undefined,
    reason: "similar_layout",
  };
}

function _getSourceKeysUsedBy(fills: readonly CarriedFill[]): Set<string> {
  return new Set(
    fills.flatMap((item) => {
      return item.fill.kind === "column"
        ? [item.fill.sourceColumn.toLowerCase()]
        : [];
    }),
  );
}

function _toMatchPrefill({
  match,
  options,
  pool,
  helpers,
}: {
  match: CrosswalkMatchT;
  options: PrefillLayoutOptions;
  pool: Readonly<{
    targets: readonly CrosswalkMatchTarget[];
    sources: readonly ColumnProfile.T[];
  }>;
  helpers: PrefillLayoutHelpers;
}): CrosswalkPrefill | undefined {
  const column = options.columns.find((candidate) => {
    return candidate.id === match.columnId;
  });
  const source = pool.sources.find((candidate) => {
    return candidate.columnName === match.sourceColumn;
  });
  const target = pool.targets.find((candidate) => {
    return candidate.columnId === match.columnId;
  });
  if (!column || !source || !target) {
    return undefined;
  }
  const fill = _toMatchedFill({
    column,
    source,
    target: target.profile,
    entriesById: options.entriesById,
    dateFormat: options.dateFormatsBySourceColumn?.get(source.columnName),
    helpers,
  });
  return {
    columnId: column.id,
    fill,
    status: match.band === "match" ? "confirmed" : "suggested",
    confidence: match.score,
    reason: match.reason,
  };
}

/** The scorer's fills for the columns and sources no carried fill took. */
function _getMatchPrefills({
  options,
  carried,
  helpers,
}: {
  options: PrefillLayoutOptions;
  carried: readonly CarriedFill[];
  helpers: PrefillLayoutHelpers;
}): CrosswalkPrefill[] {
  const carriedIds = new Set(
    carried.map((item) => {
      return item.columnId;
    }),
  );
  const usedSourceKeys = _getSourceKeysUsedBy(carried);
  const pool = {
    targets: options.targets.filter((target) => {
      return !carriedIds.has(target.columnId);
    }),
    sources: options.sources.filter((source) => {
      return !usedSourceKeys.has(source.columnName.toLowerCase());
    }),
  };
  return helpers.matchLayoutColumns(pool).flatMap((match) => {
    const prefill = _toMatchPrefill({ match, options, pool, helpers });
    return prefill ? [prefill] : [];
  });
}

/**
 * The fills a layout starts with, in column order, each with its status and
 * how sure the match was. Called by `CrosswalkMatchModule.prefillLayout` when
 * a layout is first added to a crosswalk and again once its values are read.
 */
export function prefillLayout(
  options: PrefillLayoutOptions,
  helpers: PrefillLayoutHelpers,
): CrosswalkPrefill[] {
  // Fills carried over from a similar layout come first, as suggestions.
  // The scorer then fills the rest from the source columns no carried fill
  // uses: a match is confirmed, a suggestion is not, and the score is the
  // confidence. A governed column's fill translates codes with
  // `chooseCodeList`; any other column's gets `suggestConvert`.
  const columnIds = new Set(
    options.columns.map((column) => {
      return column.id;
    }),
  );
  const carried = (options.carriedOver ?? []).filter((item) => {
    return columnIds.has(item.columnId);
  });
  const prefillsByColumnId = new Map<string, CrosswalkPrefill>(
    [
      ...carried.map(_toCarriedPrefill),
      ..._getMatchPrefills({ options, carried, helpers }),
    ].map((prefill) => {
      return [prefill.columnId, prefill] as const;
    }),
  );
  return options.columns.flatMap((column) => {
    const prefill = prefillsByColumnId.get(column.id);
    return prefill ? [prefill] : [];
  });
}
