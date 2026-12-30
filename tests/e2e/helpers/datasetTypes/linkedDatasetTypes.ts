import { expect } from "@playwright/test";
import { signInWithEmailPassword } from "../auth";
import { deleteDatasetFixture } from "../deleteDatasetFixture";
import { LiveSourceTable } from "../liveConnectors/LiveSourceTable";
import { parseDatasetIdFromDataManagerUrl } from "../manualUploadCloudSyncFlow";
import { seedDataDictionary } from "../seedDataDictionary";
import {
  createSupabaseAdminClient,
  getWorkspaceIdBySlug,
} from "../supabaseAdminClient";
import { LONG_WAIT } from "../timeouts";
import { manualDatasetTypes } from "./manualDatasetTypes";
import type { SavedDataset } from "../saveCloudOnlyDataset";
import type { Adapter } from "./DatasetTypeRegistry";
import type { Page } from "@playwright/test";

type Admin = ReturnType<typeof createSupabaseAdminClient>;
async function _seedStatusDictionary({
  admin,
  workspaceId,
}: {
  admin: Admin;
  workspaceId: string;
}) {
  return seedDataDictionary({
    admin,
    workspaceId,
    name: `Typed status codes ${crypto.randomUUID()}`,
    entries: [
      {
        name: "status",
        columnNames: ["status_code"],
        kind: "categorical",
        description: "Case status",
        codeList: {
          name: "Status codes",
          pairs: [
            {
              code: "A",
              label: "Active",
              acceptedSpellings: [],
              isMissing: false,
            },
            {
              code: "B",
              label: "Closed",
              acceptedSpellings: [],
              isMissing: false,
            },
          ],
        },
      },
    ],
  });
}
async function _expectLinkedSource({
  admin,
  linkedId,
  sourceId,
}: {
  admin: Admin;
  linkedId: string;
  sourceId: string;
}): Promise<void> {
  const { data } = await admin
    .from("datasets__virtual")
    .select("linked_source_dataset_id")
    .eq("dataset_id", linkedId)
    .single()
    .throwOnError();
  expect(data.linked_source_dataset_id).toBe(sourceId);
}

async function _createLinked({
  page,
  workspaceSlug,
  sourceId,
  admin,
}: {
  page: Page;
  workspaceSlug: string;
  sourceId: string;
  admin: Admin;
}): Promise<SavedDataset> {
  await page.getByRole("button", { name: "More dataset actions" }).click();
  await page.getByRole("menuitem", { name: /Apply a dictionary/ }).click();
  const statusRow = page.getByRole("row").filter({
    has: page.getByRole("button", { name: "status_code", exact: true }),
  });
  await expect(statusRow.getByRole("button", { pressed: true })).toContainText(
    "Status codes",
    { timeout: LONG_WAIT },
  );
  await page.getByText("Convert all", { exact: true }).click();
  await page.getByRole("button", { name: "Next: unmatched values" }).click();
  await page.getByRole("button", { name: "Next: save as" }).click();
  await expect(
    page.getByRole("radio", { name: /Create a new linked dataset/ }),
  ).toBeChecked();
  const linkedName = await page
    .getByLabel("Name", { exact: true })
    .inputValue();
  await page.getByRole("button", { name: "Create linked dataset" }).click();
  await expect(
    page.getByRole("gridcell", { name: "Active", exact: true }).first(),
  ).toBeVisible({ timeout: LONG_WAIT });
  await expect(
    page.getByRole("gridcell", { name: "Closed", exact: true }),
  ).toBeVisible();
  const linkedId = parseDatasetIdFromDataManagerUrl({
    url: page.url(),
    workspaceSlug,
  });
  expect(linkedId).toBeDefined();
  expect(linkedId).not.toBe(sourceId);
  await _expectLinkedSource({ admin, linkedId: linkedId!, sourceId });
  return { datasetId: linkedId!, datasetName: linkedName };
}
async function _deleteSourceAndLinked({
  admin,
  workspaceId,
  sourceId,
}: {
  admin: Admin;
  workspaceId: string;
  sourceId: string;
}): Promise<void> {
  const { data: linked } = await admin
    .from("datasets__virtual")
    .select("dataset_id")
    .eq("linked_source_dataset_id", sourceId)
    .throwOnError();
  for (const row of linked) {
    await deleteDatasetFixture({
      admin,
      workspaceId,
      datasetId: row.dataset_id,
    });
  }
  await deleteDatasetFixture({
    admin,
    workspaceId,
    datasetId: sourceId,
  });
}

async function _deleteFixtures({
  admin,
  workspaceId,
  datasetName,
  dictionaryId,
}: {
  admin: Admin;
  workspaceId: string;
  datasetName: string;
  dictionaryId: string;
}): Promise<void> {
  try {
    const { data: source } = await admin
      .from("datasets")
      .select("id")
      .eq("workspace_id", workspaceId)
      .eq("name", datasetName)
      .maybeSingle()
      .throwOnError();
    if (source) {
      await _deleteSourceAndLinked({ admin, workspaceId, sourceId: source.id });
    }
  } finally {
    await admin
      .from("data_dictionaries")
      .delete()
      .eq("id", dictionaryId)
      .throwOnError();
  }
}

/** Saves a linked dataset with a categorical conversion through the UI. */
export async function linkedDatasetTypes({
  page,
  e2eWorkerDb,
  check,
}: Parameters<Adapter>[0]): Promise<void> {
  const { workspaceSlug, primaryUser } = e2eWorkerDb;
  const admin = createSupabaseAdminClient();
  const workspaceId = await getWorkspaceIdBySlug({
    supabaseAdminClient: admin,
    slug: workspaceSlug,
  });
  const dictionaryId = await _seedStatusDictionary({ admin, workspaceId });
  const datasetName = `typed-linked-source-${crypto.randomUUID()}`;
  const [header, ...lines] = LiveSourceTable.makeCsvFromRows(
    LiveSourceTable.initialRows,
  ).split("\r\n");
  const csv = [
    `${header},status_code`,
    ...lines.map((row, i) => {
      return `${row},${i === 1 ? "B" : "A"}`;
    }),
  ].join("\r\n");
  try {
    await signInWithEmailPassword(page, { ...primaryUser, workspaceSlug });
    const source = await manualDatasetTypes.uploadTypedDataset({
      page,
      workspaceSlug,
      datasetName,
      upload: {
        name: "linked.csv",
        mimeType: "text/csv",
        buffer: Buffer.from(csv),
      },
    });
    const linked = await _createLinked({
      page,
      workspaceSlug,
      sourceId: source.datasetId,
      admin,
    });
    await check(linked, admin);
  } finally {
    await _deleteFixtures({ admin, workspaceId, datasetName, dictionaryId });
  }
}
