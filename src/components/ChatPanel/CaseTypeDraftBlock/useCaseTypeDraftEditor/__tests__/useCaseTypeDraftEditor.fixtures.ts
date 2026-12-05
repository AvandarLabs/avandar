import { renderHook, type RenderHookResult } from "@testing-library/react";
import {
  type CaseTypeDraftEditor,
  useCaseTypeDraftEditor,
} from "../useCaseTypeDraftEditor";
import type {
  ChatProposedCaseAttribute,
  ChatProposedCaseType,
} from "$/types/chat.types";
import type { DateColumnOption } from "@/components/caseFields/makeDateColumnOptions/makeDateColumnOptions";

/** Primary dataset ID for the deaths source table in draft editor tests. */
export const DATASET_ID = "0f2c9f3e-aaaa-4bbb-8ccc-ddddeeeeffff";
/** Joined census dataset ID in draft editor tests. */
export const CENSUS_DATASET_ID = "0f2c9f3e-bbbb-4bbb-8ccc-ddddeeeeffff";
/** Primary-key column ID in the primary deaths dataset. */
export const PK_COLUMN_ID = "1a2b3c4d-aaaa-4bbb-8ccc-ddddeeeeffff";
/** Label `State` column ID in the primary deaths dataset. */
export const STATE_COLUMN_ID = "2b3c4d5e-aaaa-4bbb-8ccc-ddddeeeeffff";
/** Join-key column ID in the joined census dataset. */
export const CENSUS_KEY_COLUMN_ID = "3c4d5e6f-aaaa-4bbb-8ccc-ddddeeeeffff";
/** Numeric `Population` column ID in the joined census dataset. */
export const POPULATION_COLUMN_ID = "4d5e6f70-aaaa-4bbb-8ccc-ddddeeeeffff";
/** Date column ID in the joined census dataset for per-period rule tests. */
export const CENSUS_DATE_COLUMN_ID = "5e6f7081-bbbb-4bbb-8ccc-ddddeeeeffff";
/** Optional third hospital dataset ID for add/switch source tests. */
export const HOSPITAL_DATASET_ID = "8a9b0cad-cccc-4bbb-8ccc-ddddeeeeffff";
/** Numeric `Beds` column ID in the optional hospital dataset. */
export const BEDS_COLUMN_ID = "9b0cad12-cccc-4bbb-8ccc-ddddeeeeffff";
/** Numeric `Cases` column ID added to the primary dataset in field tests. */
export const CASES_COLUMN_ID = "0cad1234-cccc-4bbb-8ccc-ddddeeeeffff";

/** A catalog with no date columns, for tests that set no period. */
export const NO_DATE_COLUMNS: Readonly<
  Record<string, readonly DateColumnOption[]>
> = {};

const DEFAULT_ATTRIBUTES: readonly ChatProposedCaseAttribute[] = [
  {
    datasetId: DATASET_ID,
    columnId: PK_COLUMN_ID,
    name: "Row id",
    isIncluded: true,
    valueShape: "single",
    valuePickerRuleType: "first",
  },
  {
    datasetId: DATASET_ID,
    columnId: STATE_COLUMN_ID,
    name: "State",
    isIncluded: true,
    valueShape: "single",
    valuePickerRuleType: "most_frequent",
  },
  {
    datasetId: CENSUS_DATASET_ID,
    columnId: CENSUS_KEY_COLUMN_ID,
    name: "Census county code",
    isIncluded: true,
    valueShape: "single",
    valuePickerRuleType: "first",
  },
  {
    datasetId: CENSUS_DATASET_ID,
    columnId: POPULATION_COLUMN_ID,
    name: "Population",
    isIncluded: true,
    valueShape: "single",
    valuePickerRuleType: "max",
  },
];

/** Builds a fresh two-dataset proposed case type draft fixture. */
export function makeDraft(): ChatProposedCaseType {
  return {
    name: "COVID death record",
    description: "One reported death",
    allowManualCreation: false,
    sourceDatasets: [
      { datasetId: DATASET_ID, primaryKeyColumnId: PK_COLUMN_ID },
      {
        datasetId: CENSUS_DATASET_ID,
        primaryKeyColumnId: CENSUS_KEY_COLUMN_ID,
      },
    ],
    labelColumnId: STATE_COLUMN_ID,
    attributes: DEFAULT_ATTRIBUTES.map((attribute) => {
      return { ...attribute };
    }),
    manualEntryAttributes: [{ name: "Review notes", isIncluded: false }],
  };
}

/** Renders `useCaseTypeDraftEditor` with default fixture options. */
export function renderDraftEditor(
  options?: Readonly<{
    proposedDraft?: ChatProposedCaseType;
    dateColumnOptionsByDatasetId?: Readonly<
      Record<string, readonly DateColumnOption[]>
    >;
  }>,
): RenderHookResult<CaseTypeDraftEditor, unknown> {
  return renderHook(() => {
    return useCaseTypeDraftEditor({
      proposedDraft: options?.proposedDraft ?? makeDraft(),
      dateColumnOptionsByDatasetId:
        options?.dateColumnOptionsByDatasetId ?? NO_DATE_COLUMNS,
    });
  });
}
