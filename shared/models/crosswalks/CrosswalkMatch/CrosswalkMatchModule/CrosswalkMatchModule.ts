import { CrosswalkMapping } from "$/models/crosswalks/CrosswalkMapping/CrosswalkMapping.ts";
import { prefillLayout as _prefillLayout } from "$/models/crosswalks/CrosswalkMatch/CrosswalkMatchModule/prefillLayout.ts";
import { ColumnProfile } from "$/models/dataDictionaries/ColumnProfile/ColumnProfile.ts";
import { DictionaryMatch } from "$/models/dataDictionaries/DictionaryMatch/DictionaryMatch.ts";
import type {
  CrosswalkMatchT,
  CrosswalkMatchTarget,
  CrosswalkPrefill,
} from "$/models/crosswalks/CrosswalkMatch/CrosswalkMatch.types.ts";
import type {
  CarriedFill,
  PrefillLayoutOptions,
} from "$/models/crosswalks/CrosswalkMatch/CrosswalkMatchModule/prefillLayout.ts";
import type { DataDictionaryCodeList } from "$/models/dataDictionaries/DataDictionaryCodeList/DataDictionaryCodeList.ts";
import type { DictionaryMatch as DictionaryMatchTypes } from "$/models/dataDictionaries/DictionaryMatch/DictionaryMatch.ts";
import type { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType.ts";
import type { Dataset } from "$/models/datasets/Dataset/Dataset.ts";

/** A value share at or above this, with unlike names, is a value match. */
const SAME_VALUES_SCORE = 0.9;

const DIGITS_PATTERN = /^[0-9]+$/;

type Candidate = CrosswalkMatchT & { targetIndex: number; sourceIndex: number };

function _toNameAndTypeProfiles(
  options: Readonly<{
    datasetId: Dataset.Id;
    datasetName: string;
    columns: ReadonlyArray<{ name: string; dataType: AvaDataType.T }>;
  }>,
): ColumnProfile.T[] {
  return options.columns.map((column) => {
    return {
      datasetId: options.datasetId,
      datasetName: options.datasetName,
      columnName: column.name,
      dataType: column.dataType,
      rowCount: 0,
      nonNullCount: 0,
      distinctCount: 0,
      values: undefined,
      dateShare: undefined,
      numberRange: undefined,
    };
  });
}

function _toCandidate({
  target,
  source,
  indexes,
}: {
  target: Readonly<CrosswalkMatchTarget>;
  source: Readonly<ColumnProfile.T>;
  indexes: { targetIndex: number; sourceIndex: number };
}): Candidate | undefined {
  const matchScore = ColumnProfile.getMatchScore(target.profile, source);
  if (matchScore.band === "none") {
    return undefined;
  }
  const isValueMatch =
    (matchScore.valueScore ?? 0) >= SAME_VALUES_SCORE &&
    matchScore.nameScore < ColumnProfile.SUGGESTION_SCORE;
  return {
    columnId: target.columnId,
    sourceColumn: source.columnName,
    score: matchScore.score,
    band: matchScore.band,
    reason: isValueMatch ? "same_values" : "name_and_type",
    ...indexes,
  };
}

function _matchLayoutColumns(
  options: Readonly<{
    targets: readonly CrosswalkMatchTarget[];
    sources: readonly ColumnProfile.T[];
  }>,
): CrosswalkMatchT[] {
  const candidates = options.targets
    .flatMap((target, targetIndex) => {
      return options.sources.flatMap((source, sourceIndex) => {
        const candidate = _toCandidate({
          target,
          source,
          indexes: { targetIndex, sourceIndex },
        });
        return candidate ? [candidate] : [];
      });
    })
    .sort((candidateA, candidateB) => {
      return (
        candidateB.score - candidateA.score ||
        candidateA.targetIndex - candidateB.targetIndex ||
        candidateA.sourceIndex - candidateB.sourceIndex
      );
    });
  const chosen = candidates.reduce<Candidate[]>((picked, candidate) => {
    const isTaken = picked.some((pick) => {
      return (
        pick.targetIndex === candidate.targetIndex ||
        pick.sourceIndex === candidate.sourceIndex
      );
    });
    return isTaken ? picked : [...picked, candidate];
  }, []);
  return chosen
    .sort((pickA, pickB) => {
      return pickA.targetIndex - pickB.targetIndex;
    })
    .map(
      ({ targetIndex: _targetIndex, sourceIndex: _sourceIndex, ...match }) => {
        return match;
      },
    );
}

function _findColumnName({
  name,
  columnNames,
}: {
  name: string;
  columnNames: readonly string[];
}): string | undefined {
  const key = name.toLowerCase();
  return columnNames.find((columnName) => {
    return columnName.toLowerCase() === key;
  });
}

function _carryOverFill({
  fill,
  columnNames,
}: {
  fill: CrosswalkMapping.Fill;
  columnNames: readonly string[];
}): CrosswalkMapping.Fill | undefined {
  if (fill.kind === "column") {
    const sourceColumn = _findColumnName({
      name: fill.sourceColumn,
      columnNames,
    });
    return sourceColumn === undefined ? undefined : { ...fill, sourceColumn };
  }
  if (fill.kind === "expression") {
    const hasEveryColumn = CrosswalkMapping.getCombineColumnNames(
      fill.sql,
    ).every((name) => {
      return _findColumnName({ name, columnNames }) !== undefined;
    });
    return hasEveryColumn ? fill : undefined;
  }
  return fill;
}

function _carryOverFills(
  options: Readonly<{
    fills: readonly CarriedFill[];
    columnNames: readonly string[];
  }>,
): CarriedFill[] {
  return options.fills.flatMap((item) => {
    const fill = _carryOverFill({
      fill: item.fill,
      columnNames: options.columnNames,
    });
    return fill === undefined ? [] : [{ columnId: item.columnId, fill }];
  });
}

function _chooseCodeList(
  options: Readonly<{
    profile: ColumnProfile.T;
    entry: DictionaryMatchTypes.Entry;
  }>,
):
  | {
      codeListId: DataDictionaryCodeList.Id;
      holdsLabels: boolean;
      coverage: number | undefined;
    }
  | undefined {
  const best = DictionaryMatch.getBestCodeList(options.profile, options.entry);
  return best === undefined
    ? undefined
    : {
        codeListId: best.codeListId,
        holdsLabels: best.direction === "encode",
        coverage: best.coverage,
      };
}

/** The one length every listed value has when every one is digits. */
function _getDigitLength(
  profile: Readonly<ColumnProfile.T>,
): number | undefined {
  const values = (profile.values ?? []).map((item) => {
    return item.value.trim();
  });
  const lengths = new Set(
    values.map((value) => {
      return value.length;
    }),
  );
  const isAllDigits = values.every((value) => {
    return DIGITS_PATTERN.test(value);
  });
  return values.length > 0 && isAllDigits && lengths.size === 1
    ? [...lengths][0]
    : undefined;
}

function _needsPadding({
  source,
  length,
}: {
  source: Readonly<ColumnProfile.T>;
  length: number;
}): boolean {
  const values = (source.values ?? []).map((item) => {
    return item.value.trim();
  });
  return (
    (source.dataType === "bigint" || source.dataType === "varchar") &&
    values.length > 0 &&
    values.every((value) => {
      return DIGITS_PATTERN.test(value) && value.length <= length;
    }) &&
    values.some((value) => {
      return value.length < length;
    })
  );
}

function _suggestConvert(
  options: Readonly<{
    source: ColumnProfile.T;
    target: ColumnProfile.T;
    targetDataType: AvaDataType.T;
    dateFormat: string | undefined;
  }>,
): CrosswalkMapping.Convert | undefined {
  // Read as a date when the target is a date and the source is text in a
  // detected format. Pad with zeros when every target value is a digit
  // string of one length and some source values are shorter.
  const isDateTarget =
    options.targetDataType === "date" || options.targetDataType === "timestamp";
  if (
    isDateTarget &&
    options.source.dataType === "varchar" &&
    options.dateFormat !== undefined
  ) {
    return { kind: "parse_date", format: options.dateFormat };
  }
  const length = _getDigitLength(options.target);
  return length !== undefined &&
    _needsPadding({ source: options.source, length })
    ? { kind: "pad_text", length }
    : undefined;
}

/**
 * Pure helpers for mapping a layout onto a crosswalk's columns: scoring its
 * columns against the combined dataset's, carrying fills over from a
 * similar layout, choosing a governed column's code list, and spotting a
 * conversion a column needs. It runs on the device, so it works offline:
 * use it to prefill a new layout's fills, for example when datasets with a
 * new column layout are added to a crosswalk.
 */
export const CrosswalkMatchModule = {
  /**
   * Profiles that hold only a dataset's column names and types, with no
   * values, for a dataset that has not been read yet. The scorer rescales to
   * name and type when values are missing.
   */
  toNameAndTypeProfiles: _toNameAndTypeProfiles,

  /**
   * The source column each target is filled with, one to one: every pair in
   * the match or suggestion band, best score first, ties by target order and
   * then source order. Returned in target order.
   */
  matchLayoutColumns: _matchLayoutColumns,

  /**
   * The fills of a similar layout that still work for a layout with these
   * column names: matching column fills renamed to this layout's spelling,
   * every constant and empty, and expressions whose placeholders all exist.
   */
  carryOverFills: _carryOverFills,

  /**
   * The code list a governed column should translate with, and whether its
   * source holds labels. Undefined when the entry has no code list.
   */
  chooseCodeList: _chooseCodeList,

  /**
   * The conversion a source column likely needs to fill a target, such as
   * reading text as a date or padding ZIP `501` to `00501`.
   */
  suggestConvert: _suggestConvert,

  /**
   * The fills a layout starts with, in column order, each with its status and
   * how sure the match was.
   */
  prefillLayout: (options: PrefillLayoutOptions): CrosswalkPrefill[] => {
    return _prefillLayout(options, {
      matchLayoutColumns: _matchLayoutColumns,
      chooseCodeList: _chooseCodeList,
      suggestConvert: _suggestConvert,
    });
  },
};
