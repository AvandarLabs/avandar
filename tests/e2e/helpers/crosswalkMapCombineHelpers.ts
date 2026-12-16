import { expect, test as base } from "../fixtures/e2e.fixture";
import { signInWithEmailPassword } from "./auth";
import {
  CROSSWALK_KINGS_APRIL_CSV_PATH,
  CROSSWALK_KINGS_CSV_EXPECTED_ROW_COUNT,
  CROSSWALK_KINGS_MARCH_CSV_PATH,
  CROSSWALK_QUEENS_CSV_EXPECTED_ROW_COUNT,
  CROSSWALK_QUEENS_MARCH_CSV_PATH,
} from "./constants";
import { deleteDatasetFixture } from "./deleteDatasetFixture";
import { importDatasetViaUi } from "./importDatasetViaUi";
import { seedDataDictionary } from "./seedDataDictionary";
import {
  createSupabaseAdminClient,
  getWorkspaceIdBySlug,
} from "./supabaseAdminClient";
import { LONG_WAIT } from "./timeouts";
import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types";
import type { E2EWorkerDb } from "../fixtures/e2e.fixture";
import type { SeedEntry } from "./seedDataDictionary";
import type { Page } from "@playwright/test";

const DICTIONARY_NAME = "E2E crosswalk codes";

/** Sex coded 1/2/9 (primary, as the Kings files hold it) and M/F/U. */
const CROSSWALK_DICTIONARY_ENTRIES: readonly SeedEntry[] = [
  {
    name: "sex",
    columnNames: ["GENDER", "sex"],
    kind: "categorical",
    description: "Sex recorded on the case report.",
    codeList: {
      name: "Sex (1/2/9)",
      pairs: [
        { code: "1", label: "Male", acceptedSpellings: [], isMissing: false },
        { code: "2", label: "Female", acceptedSpellings: [], isMissing: false },
        { code: "9", label: "Unknown", acceptedSpellings: [], isMissing: true },
      ],
    },
    otherCodeLists: [
      {
        name: "Sex (M/F/U)",
        pairs: [
          { code: "M", label: "Male", acceptedSpellings: [], isMissing: false },
          {
            code: "F",
            label: "Female",
            acceptedSpellings: [],
            isMissing: false,
          },
          {
            code: "U",
            label: "Unknown",
            acceptedSpellings: [],
            isMissing: true,
          },
        ],
      },
    ],
  },
];

/** An imported dataset, by its id and the name the import gave it. */
export type CrosswalkSourceDataset = { id: string; name: string };

/** The three imported line lists. */
export type CrosswalkSourceDatasets = {
  kingsMarch: CrosswalkSourceDataset;
  kingsApril: CrosswalkSourceDataset;
  queens: CrosswalkSourceDataset;
};

/** The crosswalk the test made, once its combined dataset exists. */
export type CombinedCrosswalk = {
  outputDatasetId: string;
  compiledCodeListCount: number;
};

/** The seeded dictionary, and the line lists a test imports through the UI. */
export type CrosswalkSourcesFixture = {
  admin: AvaSupabaseDBClient;
  workspaceId: string;
  /**
   * The id of every crosswalk the page opened, read from its URL. Cleanup
   * deletes only these, never another crosswalk in the workspace.
   */
  crosswalkIds: ReadonlySet<string>;
  /** Signs in and imports the three line lists. */
  signInAndImport: () => Promise<CrosswalkSourceDatasets>;
};

async function _readDatasetName(
  options: Readonly<{
    admin: AvaSupabaseDBClient;
    datasetId: string;
  }>,
): Promise<string> {
  const { data } = await options.admin
    .from("datasets")
    .select("name")
    .eq("id", options.datasetId)
    .single()
    .throwOnError();
  return data.name;
}

/** Records the id of every crosswalk the page opens, from its URL. */
function _trackCrosswalkIds(page: Page): Set<string> {
  const crosswalkIds = new Set<string>();
  page.on("framenavigated", (frame) => {
    const match = /\/crosswalks\/([0-9a-f-]{36})(?:[/?#]|$)/.exec(frame.url());
    if (match?.[1]) {
      crosswalkIds.add(match[1]);
    }
  });
  return crosswalkIds;
}

/** Deletes the crosswalks this test made, then their combined datasets. */
async function _deleteCrosswalks(
  options: Readonly<{
    admin: AvaSupabaseDBClient;
    workspaceId: string;
    crosswalkIds: ReadonlySet<string>;
  }>,
): Promise<void> {
  const { admin, workspaceId } = options;
  if (options.crosswalkIds.size === 0) {
    return;
  }
  const { data: crosswalks } = await admin
    .from("crosswalks")
    .select("id, output_dataset_id")
    .in("id", [...options.crosswalkIds])
    .throwOnError();
  if (crosswalks.length === 0) {
    return;
  }
  await admin
    .from("crosswalks")
    .delete()
    .in(
      "id",
      crosswalks.map((crosswalk) => {
        return crosswalk.id;
      }),
    )
    .throwOnError();
  for (const crosswalk of crosswalks) {
    if (crosswalk.output_dataset_id) {
      await deleteDatasetFixture({
        admin,
        datasetId: crosswalk.output_dataset_id,
        workspaceId,
      });
    }
  }
}

async function _importSourceDatasets(options: {
  page: Page;
  admin: AvaSupabaseDBClient;
  e2eWorkerDb: E2EWorkerDb;
  importedIds: string[];
}): Promise<CrosswalkSourceDatasets> {
  const { page, admin, e2eWorkerDb, importedIds } = options;
  const importOne = async ({
    filePath,
    rowCount,
  }: {
    filePath: string;
    rowCount: number;
  }): Promise<CrosswalkSourceDataset> => {
    const id = await importDatasetViaUi({
      page,
      filePath,
      expectedRowCount: rowCount,
      workspaceSlug: e2eWorkerDb.workspaceSlug,
      onDatasetCreated: (datasetId) => {
        importedIds.push(datasetId);
      },
    });
    return { id, name: await _readDatasetName({ admin, datasetId: id }) };
  };
  await signInWithEmailPassword(page, {
    email: e2eWorkerDb.primaryUser.email,
    password: e2eWorkerDb.primaryUser.password,
    workspaceSlug: e2eWorkerDb.workspaceSlug,
  });
  return {
    kingsMarch: await importOne({
      filePath: CROSSWALK_KINGS_MARCH_CSV_PATH,
      rowCount: CROSSWALK_KINGS_CSV_EXPECTED_ROW_COUNT,
    }),
    kingsApril: await importOne({
      filePath: CROSSWALK_KINGS_APRIL_CSV_PATH,
      rowCount: CROSSWALK_KINGS_CSV_EXPECTED_ROW_COUNT,
    }),
    queens: await importOne({
      filePath: CROSSWALK_QUEENS_MARCH_CSV_PATH,
      rowCount: CROSSWALK_QUEENS_CSV_EXPECTED_ROW_COUNT,
    }),
  };
}

type CleanupCrosswalkFixtureOptions = {
  admin: AvaSupabaseDBClient;
  workspaceId: string;
  crosswalkIds: ReadonlySet<string>;
  importedIds: readonly string[];
  dictionaryId: string;
};

async function _cleanupCrosswalkFixture(
  options: CleanupCrosswalkFixtureOptions,
): Promise<void> {
  const { admin, workspaceId, crosswalkIds, importedIds, dictionaryId } =
    options;
  await _deleteCrosswalks({ admin, workspaceId, crosswalkIds });
  for (const datasetId of importedIds) {
    await deleteDatasetFixture({ admin, datasetId, workspaceId });
  }
  await admin
    .from("data_dictionaries")
    .delete()
    .eq("id", dictionaryId)
    .throwOnError();
}

/**
 * Seeds the dictionary before the first page load. Afterwards it deletes
 * the crosswalks whose URLs the page opened (their layouts, columns,
 * memberships, and mappings cascade) and their combined datasets, the
 * imports, then the dictionary, whose children cascade.
 */
export const crosswalkTest = base.extend<{
  crosswalkSources: CrosswalkSourcesFixture;
}>({
  crosswalkSources: async ({ page, e2eWorkerDb }, use) => {
    const admin = createSupabaseAdminClient();
    const workspaceId = await getWorkspaceIdBySlug({
      supabaseAdminClient: admin,
      slug: e2eWorkerDb.workspaceSlug,
    });
    const crosswalkIds = _trackCrosswalkIds(page);
    const dictionaryId = await seedDataDictionary({
      admin,
      workspaceId,
      name: DICTIONARY_NAME,
      entries: CROSSWALK_DICTIONARY_ENTRIES,
    });
    const importedIds: string[] = [];
    const signInAndImport = (): Promise<CrosswalkSourceDatasets> => {
      return _importSourceDatasets({ page, admin, e2eWorkerDb, importedIds });
    };
    try {
      await use({ admin, workspaceId, crosswalkIds, signInAndImport });
    } finally {
      await _cleanupCrosswalkFixture({
        admin,
        workspaceId,
        crosswalkIds,
        importedIds,
        dictionaryId,
      });
    }
  },
});

/** Waits for the crosswalk this test made to record its combined dataset. */
export async function waitForCombinedCrosswalk(
  options: Readonly<{
    admin: AvaSupabaseDBClient;
    crosswalkIds: ReadonlySet<string>;
  }>,
): Promise<CombinedCrosswalk> {
  let combined: CombinedCrosswalk | undefined;
  await expect
    .poll(
      async () => {
        const { data } = await options.admin
          .from("crosswalks")
          .select("output_dataset_id, compiled_code_lists")
          .in("id", [...options.crosswalkIds])
          .not("output_dataset_id", "is", null)
          .throwOnError();
        const row = data[0];
        combined = row?.output_dataset_id
          ? {
              outputDatasetId: row.output_dataset_id,
              compiledCodeListCount: (row.compiled_code_lists as unknown[])
                .length,
            }
          : undefined;
        return combined;
      },
      { timeout: LONG_WAIT },
    )
    .toBeDefined();
  return combined!;
}

/** The combined dataset's columns in order, and its one reference binding. */
export async function expectCombinedDatasetColumns(
  options: Readonly<{
    admin: AvaSupabaseDBClient;
    datasetId: string;
  }>,
): Promise<void> {
  const { admin, datasetId } = options;
  const { data: columns } = await admin
    .from("dataset_columns")
    .select("name")
    .eq("dataset_id", datasetId)
    .order("column_idx")
    .throwOnError();
  expect(
    columns.map((column) => {
      return column.name;
    }),
  ).toEqual(["source_dataset", "CaseNo", "GENDER", "onset_dt", "zip"]);
  const { data: bindings } = await admin
    .from("dataset_columns__dictionary_bindings")
    .select("mode")
    .eq("dataset_id", datasetId)
    .throwOnError();
  expect(
    bindings.map((binding) => {
      return binding.mode;
    }),
  ).toEqual(["reference"]);
}
