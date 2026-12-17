import { ColumnConversion } from "$/models/dataDictionaries/ColumnConversion/ColumnConversion.ts";
import { fnv1a64Hex } from "$/utils/fnv1a64Hex/fnv1a64Hex.ts";
import type { Crosswalk } from "$/models/crosswalks/Crosswalk/Crosswalk.ts";
import type { CrosswalkSqlTranslationOutput } from "$/models/crosswalks/CrosswalkSql/CrosswalkSql.types.ts";
import type { DataDictionaryCodeList } from "$/models/dataDictionaries/DataDictionaryCodeList/DataDictionaryCodeList.ts";
import type { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType.ts";

/** The pair format `getCodeListFingerprint` hashes. */
const FINGERPRINT_PREFIX = "p1.";

type Pairs = readonly DataDictionaryCodeList.Pair[];

function _normalize(text: string): string {
  return text.trim().toLowerCase();
}

/** The first primary pair whose label or accepted spelling is `label`. */
function _findCounterpart({
  label,
  primaryPairs,
}: {
  label: string;
  primaryPairs: Pairs;
}): DataDictionaryCodeList.Pair | undefined {
  const key = _normalize(label);
  if (key === "") {
    return undefined;
  }
  return primaryPairs.find((primaryPair) => {
    return [primaryPair.label, ...primaryPair.acceptedSpellings].some(
      (spelling) => {
        return _normalize(spelling) === key;
      },
    );
  });
}

function _getSpellings(pair: DataDictionaryCodeList.Pair): string[] {
  return [pair.label, ...pair.acceptedSpellings].filter((spelling) => {
    return spelling.trim() !== "";
  });
}

function _toTranslatedPair({
  pair,
  output,
  holdsLabels,
}: {
  pair: DataDictionaryCodeList.Pair;
  output: string;
  holdsLabels: boolean;
}): DataDictionaryCodeList.Pair {
  return holdsLabels
    ? { ...pair, code: output }
    : { ...pair, label: output, acceptedSpellings: [] };
}

/**
 * What each pair of a fill's code list becomes in the combined dataset: the
 * label (labels mode) or code (codes mode) of its counterpart in the
 * primary list, so two codings of one entry come out alike. With no
 * counterpart, labels mode keeps the pair's own label and codes mode
 * outputs nothing. Use it to see what a list's values translate to, for
 * example to show a preview or build a conversion.
 *
 * `isPrimaryList` says `pairs` is the entry's primary list itself.
 */
export function getTranslationOutputs(
  options: Readonly<{
    pairs: Pairs;
    primaryPairs: Pairs;
    isPrimaryList: boolean;
    codesOutputAs: Crosswalk.CodesOutput;
  }>,
): CrosswalkSqlTranslationOutput[] {
  return options.pairs.map((pair) => {
    // A primary pair is its own counterpart. Another list's pair matches
    // the first primary pair with the same label or accepted spelling.
    const counterpart = options.isPrimaryList
      ? pair
      : _findCounterpart({
          label: pair.label,
          primaryPairs: options.primaryPairs,
        });
    if (options.codesOutputAs === "codes") {
      return { pair, output: counterpart?.code };
    }
    return { pair, output: counterpart?.label ?? pair.label };
  });
}

type ToTranslationOptions = {
  pairs: Pairs;
  primaryPairs: Pairs;
  isPrimaryList: boolean;
  holdsLabels: boolean;
  codesOutputAs: Crosswalk.CodesOutput;
};

/**
 * The conversion that turns a source column holding a code list's codes
 * (or its labels, with `holdsLabels`) into what the combined dataset
 * outputs, per `getTranslationOutputs`. Its output stays text, so cast it.
 * Use it to render a translation as SQL, for example with
 * `ColumnConversion.toCaseSql`.
 */
export function toTranslation(
  options: Readonly<ToTranslationOptions>,
): ColumnConversion.T {
  const outputs = getTranslationOutputs(options);
  // A pair whose output is blank is left out, so it passes through, as
  // `ColumnConversion` treats a blank label.
  const pairs = outputs.flatMap(({ pair, output }) => {
    return output === undefined || output.trim() === ""
      ? []
      : [
          _toTranslatedPair({
            pair,
            output,
            holdsLabels: options.holdsLabels,
          }),
        ];
  });
  // In codes mode a pair with no counterpart becomes empty rather than
  // passing through as a code of another list.
  const overrides = outputs.flatMap(({ pair, output }) => {
    if (output !== undefined) {
      return [];
    }
    const values = options.holdsLabels ? _getSpellings(pair) : [pair.code];
    return values.map((value) => {
      return { value, action: "empty" as const };
    });
  });
  return {
    // A translation fills a crosswalk column, not a dataset column.
    datasetColumnId: "",
    direction: options.holdsLabels ? "encode" : "decode",
    pairs,
    isOrdered: false,
    overrides,
    keepsOriginalAs: undefined,
    outputDataType: "varchar",
    inputDataType: undefined,
  };
}

/**
 * The type a column an entry governs takes: text in labels mode, and in
 * codes mode `bigint` when every primary code is a whole number, as
 * `ColumnConversion.getOutputDataType` decides for an encoded column.
 */
export function getGovernedDataType(
  options: Readonly<{
    codesOutputAs: Crosswalk.CodesOutput;
    primaryPairs: Pairs;
  }>,
): AvaDataType.T {
  return options.codesOutputAs === "labels"
    ? "varchar"
    : ColumnConversion.getOutputDataType({
        direction: "encode",
        pairs: options.primaryPairs,
      });
}

/**
 * A fingerprint of a code list's pairs: the same for the same codes,
 * labels, spellings, and missing flags in the same order, whatever object
 * holds them. The combined dataset records one per embedded list, and a
 * changed fingerprint means its SQL is out of date.
 */
export function getCodeListFingerprint(pairs: Pairs): string {
  const canonical = JSON.stringify(
    pairs.map((pair) => {
      return [pair.code, pair.label, pair.acceptedSpellings, pair.isMissing];
    }),
  );
  return `${FINGERPRINT_PREFIX}${fnv1a64Hex(canonical)}`;
}
