import { createElement } from "react";
import { vi } from "vitest";
import { uuid } from "$/lib/uuid";
import { DictionaryProposal } from "$/models/dataDictionaries/DictionaryProposal/DictionaryProposal";
import { render } from "@/test-utils";
import { DescribeColumnsStep } from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/DescribeColumnsStep/DescribeColumnsStep";
import type { ColumnProfile } from "$/models/dataDictionaries/ColumnProfile/ColumnProfile";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DictionarySuggestionAvailability } from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/useDictionarySuggestions/useDictionarySuggestions";
import { prop } from "@avandar/utils";

/**
 * Mantine hides a popover's dropdown when its target has no size, which is
 * always the case in jsdom, so its contents are found with `hidden: true`.
 */
export const IN_POPOVER = {
  /** Hidden used by the describe columns step test assertions. */
  hidden: true,
} as const;

const DATASET_ID = uuid<Dataset.Id>();

/** Builds a synthetic coded column profile for `DescribeColumnsStep` tests. */
export function makeCodedColumn(
  columnName: string,
  codes: readonly string[],
): ColumnProfile.T {
  return {
    datasetId: DATASET_ID,
    datasetName: "Kings",
    columnName,
    dataType: "varchar",
    rowCount: 300,
    nonNullCount: 300,
    distinctCount: codes.length,
    values: codes.map((value) => {
      return { value, rowCount: 100 };
    }),
    dateShare: undefined,
    numberRange: undefined,
  };
}

/**
 * Builds a synthetic free-text column profile for `DescribeColumnsStep` tests.
 */
export function makeTextColumn(columnName: string): ColumnProfile.T {
  return {
    ...makeCodedColumn(columnName, []),
    distinctCount: 250,
    values: undefined,
  };
}

/** Three-entry proposal fixture shared by `DescribeColumnsStep` tests. */
export const BASE_DESCRIBE_PROPOSAL = DictionaryProposal.fromColumnProfiles([
  makeCodedColumn("GENDER", ["1", "2", "9"]),
  makeTextColumn("clinic_notes"),
  makeTextColumn("visit_summary"),
]);

/** Gender key available to describe columns step tests. */
export const [GENDER_KEY = "", NOTES_KEY = "", SUMMARY_KEY = ""] =
  BASE_DESCRIBE_PROPOSAL.entries.map(prop("key"));

/** Returns `proposal` with a user-typed description on `entryKey`. */
export function withTypedDescription(
  proposal: DictionaryProposal.T,
  entryKey: string,
  description: string,
): DictionaryProposal.T {
  return DictionaryProposal.setEntryDescription(proposal, {
    entryKey,
    description,
  });
}

type RenderOptions = {
  proposal?: DictionaryProposal.T;
  availability?: DictionarySuggestionAvailability;
  hasValuesToMap?: boolean;
  statusByEntryKey?: ReadonlyMap<string, "pending" | "failed">;
  isSuggesting?: boolean;
  progress?: { done: number; total: number };
};

/** Renders `DescribeColumnsStep` with default props and spy callbacks. */
export function renderDescribeColumnsStep(options: RenderOptions = {}): {
  dispatch: ReturnType<typeof vi.fn>;
  onSuggest: ReturnType<typeof vi.fn>;
} {
  const dispatch = vi.fn();
  const onSuggest = vi.fn();
  render(
    createElement(DescribeColumnsStep, {
      proposal: options.proposal ?? BASE_DESCRIBE_PROPOSAL,
      suggestionAvailability: options.availability ?? "online",
      hasValuesToMap: options.hasValuesToMap ?? true,
      statusByEntryKey: options.statusByEntryKey ?? new Map(),
      isSuggesting: options.isSuggesting ?? false,
      progress: options.progress,
      dispatch,
      onSuggest,
    }),
  );
  return { dispatch, onSuggest };
}
