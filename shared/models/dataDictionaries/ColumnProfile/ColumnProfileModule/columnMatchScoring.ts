import { getNameScore } from "$/models/dataDictionaries/ColumnProfile/ColumnProfileModule/columnNameHelpers.ts";
import type {
  ColumnMatchProfile,
  ColumnMatchScore,
  ColumnProfileT,
} from "$/models/dataDictionaries/ColumnProfile/ColumnProfile.types.ts";
import type { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType.ts";

/** Scores at or above this are certainly the same column. */
export const MATCH_SCORE = 0.9;

/** Scores at or above this, below `MATCH_SCORE`, are worth suggesting. */
export const SUGGESTION_SCORE = 0.6;

/** Types in one family compare as compatible. */
const TYPE_FAMILIES: Record<AvaDataType.T, string> = {
  bigint: "number",
  double: "number",
  date: "date",
  timestamp: "date",
  time: "time",
  boolean: "boolean",
  varchar: "text",
};

/** A code made only of digits, with an optional sign or decimals. */
const NUMERIC_CODE = /^-?\d+(\.\d+)?$/;

/** Trims and lowercases a value, the way codes are compared. */
export function normalizeValue(value: string): string {
  return value.trim().toLowerCase();
}

/**
 * The key two values are compared by: trimmed and lowercased, and a numeric
 * code without its leading zeros, so `01` and `1` are one code. Only
 * comparisons use it: a code list keeps the spelling it first saw.
 */
export function getComparisonKey(value: string): string {
  const key = normalizeValue(value);
  return NUMERIC_CODE.test(key) ? key.replace(/^(-?)0+(?=\d)/, "$1") : key;
}

/** Worked out once per profile so scoring many pairs rebuilds nothing. */
export function prepareProfileForMatching(
  profile: Readonly<ColumnProfileT>,
): ColumnMatchProfile {
  if (!profile.values) {
    return { profile, valueRows: undefined, totalValueRows: 0 };
  }
  const valueRows = new Map<string, number>();
  let totalValueRows = 0;
  profile.values.forEach((item) => {
    const key = getComparisonKey(item.value);
    valueRows.set(key, (valueRows.get(key) ?? 0) + item.rowCount);
    totalValueRows += item.rowCount;
  });
  return { profile, valueRows, totalValueRows };
}

/** The share of `from`'s rows whose value `other` lists too. */
function _getListedShare({
  from,
  other,
}: {
  from: Readonly<ColumnMatchProfile>;
  other: ReadonlyMap<string, number>;
}): number {
  if (!from.valueRows || from.totalValueRows === 0) {
    return 0;
  }
  let sharedRows = 0;
  from.valueRows.forEach((rowCount, key) => {
    if (other.has(key)) {
      sharedRows += rowCount;
    }
  });
  return sharedRows / from.totalValueRows;
}

function _getRangeOverlap({
  rangeA,
  rangeB,
}: {
  rangeA: Readonly<{ min: number; max: number }>;
  rangeB: Readonly<{ min: number; max: number }>;
}): number {
  const overlap =
    Math.min(rangeA.max, rangeB.max) - Math.max(rangeA.min, rangeB.min);
  const span =
    Math.max(rangeA.max, rangeB.max) - Math.min(rangeA.min, rangeB.min);
  if (overlap < 0) {
    return 0;
  }
  return span === 0 ? 1 : overlap / span;
}

function _getValueScore({
  matchA,
  matchB,
}: {
  matchA: Readonly<ColumnMatchProfile>;
  matchB: Readonly<ColumnMatchProfile>;
}): number | undefined {
  if (matchA.valueRows && matchB.valueRows) {
    return (
      (_getListedShare({ from: matchA, other: matchB.valueRows }) +
        _getListedShare({ from: matchB, other: matchA.valueRows })) /
      2
    );
  }
  const rangeA = matchA.profile.numberRange;
  const rangeB = matchB.profile.numberRange;
  return rangeA && rangeB ? _getRangeOverlap({ rangeA, rangeB }) : undefined;
}

/** How alike two columns' data types are: 1, 0.5 for text, or 0. */
export function getTypeScore(
  typeA: AvaDataType.T,
  typeB: AvaDataType.T,
): number {
  if (TYPE_FAMILIES[typeA] === TYPE_FAMILIES[typeB]) {
    return 1;
  }
  return typeA === "varchar" || typeB === "varchar" ? 0.5 : 0;
}

/**
 * The highest score two columns could reach once their name and type scores
 * are known, whatever their values hold. A pair under the suggestion score
 * here never needs its values compared.
 */
export function getBestPossibleScore(
  nameScore: number,
  typeScore: number,
): number {
  return 0.45 * nameScore + 0.2 * typeScore + 0.35;
}

/**
 * `getMatchScore` for profiles prepared once, given the name score, so a
 * caller can score many pairs without rebuilding anything.
 */
export function getMatchScoreFromPrepared(
  matchA: Readonly<ColumnMatchProfile>,
  matchB: Readonly<ColumnMatchProfile>,
  nameScore: number,
): ColumnMatchScore {
  const valueScore = _getValueScore({ matchA, matchB });
  const typeScore = getTypeScore(
    matchA.profile.dataType,
    matchB.profile.dataType,
  );
  // When values cannot be compared, name and type carry the whole score.
  const parts = [
    { weight: 0.45, score: nameScore },
    { weight: 0.2, score: typeScore },
    ...(valueScore === undefined ? [] : [{ weight: 0.35, score: valueScore }]),
  ];
  const totalWeight = parts.reduce((sum, part) => {
    return sum + part.weight;
  }, 0);
  const score =
    parts.reduce((sum, part) => {
      return sum + part.weight * part.score;
    }, 0) / totalWeight;
  const band =
    score >= MATCH_SCORE
      ? "match"
      : score >= SUGGESTION_SCORE
        ? "suggestion"
        : "none";
  return { score, nameScore, valueScore, typeScore, band };
}

/**
 * How alike two columns are: name 0.45, values 0.35, type 0.2, with the
 * weights rescaled when values cannot be compared.
 */
export function getMatchScore(
  profileA: Readonly<ColumnProfileT>,
  profileB: Readonly<ColumnProfileT>,
): ColumnMatchScore {
  return getMatchScoreFromPrepared(
    prepareProfileForMatching(profileA),
    prepareProfileForMatching(profileB),
    getNameScore(profileA.columnName, profileB.columnName),
  );
}
