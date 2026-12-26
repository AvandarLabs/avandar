import type { ColumnCodes } from "$/models/dataDictionaries/ColumnCodes/ColumnCodes.ts";

/** Standard sex code pairs shared across ColumnCodes tests. */
export const SEX_PAIRS: ColumnCodes.Pair[] = [
  { code: "1", label: "Male", acceptedSpellings: ["M"], isMissing: false },
  { code: "2", label: "Female", acceptedSpellings: ["F"], isMissing: false },
  { code: "9", label: "Unknown", acceptedSpellings: [], isMissing: true },
];

/**
 * A binding's fields that only conversions set, as a reference binding has
 * them.
 */
export const REFERENCE_FIELDS = {
  /** Keeps original used by the column codes module test assertions. */
  keepsOriginal: false,
  /** Pinned pairs used by the column codes module test assertions. */
  pinnedPairs: undefined,
  /** Pinned is ordered used by the column codes module test assertions. */
  pinnedIsOrdered: undefined,
  /**
   * Applied dictionary version used by the column codes module test assertions.
   */
  appliedDictionaryVersion: 2,
};

/** Sample joined dictionary rows for ColumnCodes.fromRows tests. */
export const ROWS: ColumnCodes.Rows = {
  bindings: [
    {
      id: "binding-gender",
      datasetColumnId: "col-gender",
      dictionaryId: "dict-1",
      entryId: "entry-sex",
      codeListId: "list-sex",
      mode: "reference",
      direction: "decode",
      ...REFERENCE_FIELDS,
    },
    {
      id: "binding-case",
      datasetColumnId: "col-case",
      dictionaryId: "dict-1",
      entryId: "entry-case",
      codeListId: undefined,
      mode: "reference",
      direction: "decode",
      ...REFERENCE_FIELDS,
    },
    {
      id: "binding-orphan",
      datasetColumnId: "col-orphan",
      dictionaryId: undefined,
      entryId: undefined,
      codeListId: undefined,
      mode: "reference",
      direction: "decode",
      ...REFERENCE_FIELDS,
    },
  ],
  dictionaries: [{ id: "dict-1", name: "NYS measles case report", version: 3 }],
  entries: [
    { id: "entry-sex", name: "sex", description: "Sex on the report." },
    { id: "entry-case", name: "case_id", description: undefined },
  ],
  codeLists: [
    { id: "list-sex", name: "Sex (1/2/9)", isOrdered: false, pairs: SEX_PAIRS },
  ],
};
