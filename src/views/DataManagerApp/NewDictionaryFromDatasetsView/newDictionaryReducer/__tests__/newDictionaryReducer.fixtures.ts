import { prop } from "@avandar/utils";
import { uuid } from "$/lib/uuid";
import { DictionaryProposal } from "$/models/dataDictionaries/DictionaryProposal/DictionaryProposal";
import { newDictionaryReducer } from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/newDictionaryReducer/newDictionaryReducer";
import type { ColumnProfile } from "$/models/dataDictionaries/ColumnProfile/ColumnProfile";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type {
  NewDictionaryState,
  ProposalReadId,
} from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/newDictionaryReducer/newDictionaryReducer";

/** Dataset id shared across `newDictionaryReducer` test files. */
export const REDUCER_TEST_DATASET_ID = uuid<Dataset.Id>();

/** Proposal read id shared across `newDictionaryReducer` test files. */
export const REDUCER_TEST_READ_ID = uuid<ProposalReadId>();

/** Builds a synthetic categorical column profile for reducer tests. */
export function makeTestColumnProfile(
  columnName: string,
  codes: readonly string[],
): ColumnProfile.T {
  return {
    datasetId: REDUCER_TEST_DATASET_ID,
    datasetName: "Kings line list",
    columnName,
    dataType: "varchar",
    rowCount: 200,
    nonNullCount: 200,
    distinctCount: codes.length,
    values: codes.map((value) => {
      return { value, rowCount: 50 };
    }),
    dateShare: undefined,
    numberRange: undefined,
  };
}

/** Two-column coded proposal shared by `newDictionaryReducer` tests. */
export const REDUCER_TEST_PROPOSAL = DictionaryProposal.fromColumnProfiles([
  makeTestColumnProfile("GENDER", ["1", "2", "9"]),
  makeTestColumnProfile("hosp_yn", ["Y", "N"]),
]);

/** Dispatches picking and reading `REDUCER_TEST_PROPOSAL` into `state`. */
export function readTestProposalIntoState(
  state: NewDictionaryState,
): NewDictionaryState {
  const picked = state.pickedDatasetIds.includes(REDUCER_TEST_DATASET_ID)
    ? state
    : newDictionaryReducer(state, {
        type: "toggle_dataset",
        datasetId: REDUCER_TEST_DATASET_ID,
      });
  return newDictionaryReducer(picked, {
    type: "datasets_read",
    proposal: REDUCER_TEST_PROPOSAL,
    datasetIds: [REDUCER_TEST_DATASET_ID],
    readId: REDUCER_TEST_READ_ID,
    defaultName: "Kings line list codes",
  });
}

/** Code list keys derived from `REDUCER_TEST_PROPOSAL`. */
export function getTestProposalCodeListKeys(): string[] {
  return DictionaryProposal.getCodings(REDUCER_TEST_PROPOSAL).codeLists.map(
    prop("key"),
  );
}
