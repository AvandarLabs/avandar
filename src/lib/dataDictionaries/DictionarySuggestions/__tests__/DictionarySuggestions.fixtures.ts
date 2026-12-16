import { DictionaryProposal } from "$/models/dataDictionaries/DictionaryProposal/DictionaryProposal";
import type { ColumnProfile } from "$/models/dataDictionaries/ColumnProfile/ColumnProfile";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";

// Fixed, since the order proposals read datasets in can depend on their ids.
/** Bronx ID available to dictionary suggestions tests. */
export const BRONX_ID = "00000000-0000-4000-8000-000000000001" as Dataset.Id;
/** Erie ID available to dictionary suggestions tests. */
export const ERIE_ID = "00000000-0000-4000-8000-000000000002" as Dataset.Id;

/** Builds a test profiled column fixture for DictionarySuggestions tests. */
export function makeTestColumnProfile(
  columnName: string,
  codes: readonly string[] | undefined,
  datasetId: Dataset.Id = BRONX_ID,
): ColumnProfile.T {
  return {
    datasetId,
    datasetName: "Bronx",
    columnName,
    dataType: "varchar",
    rowCount: 400,
    nonNullCount: 400,
    distinctCount: codes?.length ?? 400,
    values: codes?.map((value) => {
      return { value, rowCount: 100 };
    }),
    dateShare: undefined,
    numberRange: undefined,
  };
}

/** Returns the first code list from a dictionary proposal or throws. */
export function getFirstCodeList(
  proposal: DictionaryProposal.T,
): DictionaryProposal.CodeList {
  const [codeList] = DictionaryProposal.getCodings(proposal).codeLists;
  if (!codeList) {
    throw new Error("The proposal has no code lists.");
  }
  return codeList;
}

/** Sample labels request fixture shared across DictionarySuggestions tests. */
export const SAMPLE_LABELS_REQUEST = {
  /** Task used by the dictionary suggestions test assertions. */
  task: "labels" as const,
  /** Locale used by the dictionary suggestions test assertions. */
  locale: "en",
  /** Column used by the dictionary suggestions test assertions. */
  column: {
    name: "GENDER",
    otherNames: [],
    kind: "categorical" as const,
    values: ["1"],
  },
};
