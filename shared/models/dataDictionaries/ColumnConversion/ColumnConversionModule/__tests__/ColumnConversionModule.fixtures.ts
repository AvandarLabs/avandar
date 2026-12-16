import type { ColumnConversion } from "$/models/dataDictionaries/ColumnConversion/ColumnConversion.ts";
import type { DataDictionaryCodeList } from "$/models/dataDictionaries/DataDictionaryCodeList/DataDictionaryCodeList.ts";

/** Standard sex code pairs shared across ColumnConversion tests. */
export const SEX_PAIRS: DataDictionaryCodeList.Pair[] = [
  {
    code: "1",
    label: "Male",
    acceptedSpellings: ["M", "man"],
    isMissing: false,
  },
  { code: "2", label: "Female", acceptedSpellings: ["F"], isMissing: false },
  { code: "9", label: "Unknown", acceptedSpellings: [], isMissing: true },
];

/** Sample ordered SES pairs with duplicate and blank labels. */
export const SES_PAIRS: DataDictionaryCodeList.Pair[] = [
  { code: "1", label: "Low", acceptedSpellings: [], isMissing: false },
  { code: "2", label: "High", acceptedSpellings: [], isMissing: false },
  { code: "9", label: "Unknown", acceptedSpellings: [], isMissing: true },
  { code: "99", label: "Unknown", acceptedSpellings: [], isMissing: true },
  { code: "5", label: " ", acceptedSpellings: [], isMissing: false },
];

/** Builds a test ColumnConversion record with defaults. */
export function makeConversion(
  overrides: Partial<ColumnConversion.T> = {},
): ColumnConversion.T {
  return {
    datasetColumnId: "col-gender",
    direction: "decode",
    pairs: SEX_PAIRS,
    isOrdered: false,
    overrides: [],
    keepsOriginalAs: undefined,
    outputDataType: "varchar",
    inputDataType: undefined,
    ...overrides,
  };
}

/** Builds a simple non-missing code/label pair. */
export function makePair(
  code: string,
  label = "x",
): DataDictionaryCodeList.Pair {
  return { code, label, acceptedSpellings: [], isMissing: false };
}
