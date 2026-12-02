import { screen, within } from "@/test-utils";
import { getMantineSelectDropdown } from "@/test-utils/pickMantineSelectOption";
import type { Workspace } from "$/models/Workspace/Workspace";
import type {
  ChatProposedCaseAttribute,
  ChatProposedCaseType,
} from "$/types/chat.types";

/** Dataset ID for the primary `long-us-deaths.csv` fixture table. */
export const DEATHS_DATASET_ID = "0f2c9f3e-aaaa-4bbb-8ccc-ddddeeeeffff";
/** Dataset ID for the joined `county-census.csv` fixture table. */
export const CENSUS_DATASET_ID = "0f2c9f3e-bbbb-4bbb-8ccc-ddddeeeeffff";
/** Primary join-key `fips` column ID in `long-us-deaths.csv`. */
export const FIPS_COLUMN_ID = "1a2b3c4d-aaaa-4bbb-8ccc-ddddeeeeffff";
/** Label `state` column ID in `long-us-deaths.csv`. */
export const STATE_COLUMN_ID = "2b3c4d5e-aaaa-4bbb-8ccc-ddddeeeeffff";
/** Numeric `deaths_total` column ID in `long-us-deaths.csv`. */
export const DEATHS_COLUMN_ID = "3c4d5e6f-aaaa-4bbb-8ccc-ddddeeeeffff";
/** Join-key `county_fips` column ID in `county-census.csv`. */
export const CENSUS_FIPS_COLUMN_ID = "5e6f7081-aaaa-4bbb-8ccc-ddddeeeeffff";
/** Numeric `population` column ID in `county-census.csv`. */
export const POPULATION_COLUMN_ID = "6f708192-aaaa-4bbb-8ccc-ddddeeeeffff";
/** Column ID absent from `CATALOG_DATASETS`, used for missing-column tests. */
export const UNLISTED_COLUMN_ID = "7a8b9cad-aaaa-4bbb-8ccc-ddddeeeeffff";
/** Date `report_date` column ID in `long-us-deaths.csv`. */
export const REPORT_DATE_COLUMN_ID = "7a8b9c0d-aaaa-4bbb-8ccc-ddddeeeeffff";
/** Dataset ID for the optional third `hospitals.csv` fixture table. */
export const HOSPITAL_DATASET_ID = "8a9b0cad-cccc-4bbb-8ccc-ddddeeeeffff";
/** Numeric `beds` column ID in `hospitals.csv`. */
export const BEDS_COLUMN_ID = "9b0cad12-cccc-4bbb-8ccc-ddddeeeeffff";
/** Numeric `confirmed_cases` column ID in `long-us-deaths.csv`. */
export const CONFIRMED_COLUMN_ID = "0cad1234-cccc-4bbb-8ccc-ddddeeeeffff";
/** Workspace ID supplied to `CaseTypeDraftBlock` render tests. */
export const WORKSPACE_ID =
  "4d5e6f70-aaaa-4bbb-8ccc-ddddeeeeffff" as Workspace.Id;

/** Workspace dataset catalog fixtures backing `CaseTypeDraftBlock` tests. */
export const CATALOG_DATASETS = [
  {
    id: DEATHS_DATASET_ID,
    name: "long-us-deaths.csv",
    columns: [
      {
        id: FIPS_COLUMN_ID,
        name: "fips",
        datasetId: DEATHS_DATASET_ID,
        dataType: "varchar",
      },
      {
        id: STATE_COLUMN_ID,
        name: "state",
        datasetId: DEATHS_DATASET_ID,
        dataType: "varchar",
      },
      {
        id: DEATHS_COLUMN_ID,
        name: "deaths_total",
        datasetId: DEATHS_DATASET_ID,
        dataType: "bigint",
      },
      {
        id: CONFIRMED_COLUMN_ID,
        name: "confirmed_cases",
        datasetId: DEATHS_DATASET_ID,
        dataType: "bigint",
      },
      {
        id: REPORT_DATE_COLUMN_ID,
        name: "report_date",
        datasetId: DEATHS_DATASET_ID,
        dataType: "date",
      },
    ],
  },
  {
    id: CENSUS_DATASET_ID,
    name: "county-census.csv",
    columns: [
      {
        id: CENSUS_FIPS_COLUMN_ID,
        name: "county_fips",
        datasetId: CENSUS_DATASET_ID,
        dataType: "varchar",
      },
      {
        id: POPULATION_COLUMN_ID,
        name: "population",
        datasetId: CENSUS_DATASET_ID,
        dataType: "bigint",
      },
    ],
  },
  {
    id: HOSPITAL_DATASET_ID,
    name: "hospitals.csv",
    columns: [
      {
        id: BEDS_COLUMN_ID,
        name: "beds",
        datasetId: HOSPITAL_DATASET_ID,
        dataType: "bigint",
      },
    ],
  },
];

const DEFAULT_ATTRIBUTES: readonly ChatProposedCaseAttribute[] = [
  {
    datasetId: DEATHS_DATASET_ID,
    columnId: FIPS_COLUMN_ID,
    name: "County code",
    isIncluded: true,
    valueShape: "single",
    valuePickerRuleType: "first",
  },
  {
    datasetId: DEATHS_DATASET_ID,
    columnId: STATE_COLUMN_ID,
    name: "State",
    isIncluded: true,
    valueShape: "single",
    valuePickerRuleType: "most_frequent",
  },
  {
    datasetId: DEATHS_DATASET_ID,
    columnId: DEATHS_COLUMN_ID,
    name: "Total deaths",
    isIncluded: false,
    valueShape: "single",
    valuePickerRuleType: "sum",
  },
  {
    datasetId: CENSUS_DATASET_ID,
    columnId: CENSUS_FIPS_COLUMN_ID,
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

/** Builds a fresh two-dataset case type draft fixture. */
export function makeDraft(): ChatProposedCaseType {
  return {
    name: "County COVID record",
    description: "One county's reported deaths",
    allowManualCreation: false,
    sourceDatasets: [
      { datasetId: DEATHS_DATASET_ID, primaryKeyColumnId: FIPS_COLUMN_ID },
      {
        datasetId: CENSUS_DATASET_ID,
        primaryKeyColumnId: CENSUS_FIPS_COLUMN_ID,
      },
    ],
    labelColumnId: STATE_COLUMN_ID,
    attributes: DEFAULT_ATTRIBUTES.map((attribute) => {
      return { ...attribute };
    }),
    manualEntryAttributes: [{ name: "Review notes", isIncluded: false }],
  };
}

/** The input of a row's "Value to keep" select, not its dropdown list. */
export function getRuleInput(fieldName: string): HTMLElement {
  const input = screen
    .getAllByLabelText(`Value to keep for ${fieldName}`)
    .find((element) => {
      return element.tagName === "INPUT";
    });
  if (!input) {
    throw new Error(`No value to keep select for ${fieldName}`);
  }
  return input;
}

/** The One value / Every value control of a field's row. */
export function getValueShapeControl(fieldName: string): HTMLElement {
  return screen.getByRole("radiogroup", {
    name: `How many values ${fieldName} keeps`,
  });
}

/** The option labels a row's value rule select offers, in order. */
export function offeredRules(selectLabel: string): string[] {
  return within(getMantineSelectDropdown(selectLabel))
    .queryAllByRole("option", { hidden: true })
    .map((option) => {
      return option.textContent ?? "";
    });
}
