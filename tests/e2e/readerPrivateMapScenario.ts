import { withDataPageContext } from "./dataPagePublicLinkTestHelpers";
import { expect } from "./fixtures/e2e.fixture";
import {
  assignE2ESecondaryMemberBuiltinRoleGroup,
  restoreE2ESecondaryMemberRoleGroup,
} from "./helpers/assignE2ESecondaryMemberRole";
import { seedDataPageWithDraft } from "./helpers/dataPageHelpers";
import { deleteDatasetFixture } from "./helpers/deleteDatasetFixture";
import { deleteMapsByIds } from "./helpers/deleteMapsByIds";
import { importCsvRows } from "./helpers/pageFilters/importCsvRows";
import { seedAvaMap } from "./helpers/seedAvaMap";
import { deleteDataPagesByIds } from "./helpers/seedDataPage";
import { seedDatasetForMap } from "./helpers/seedDatasetForMap";
import { createE2ESupabaseViewerClient } from "./helpers/supabase";
import {
  createSupabaseAdminClient,
  getDatasetParquetObjectPath,
  WORKSPACES_STORAGE_BUCKET,
} from "./helpers/supabaseAdminClient";
import {
  checkPrivateDraftMap,
  checkPrivateEditorMap,
  replicateReadableMapDataset,
} from "./readerPrivateMapChecks";
import { makeEmptyDraftDocument } from "./readerScenarioFixtures";
import type { E2EWorkerDb } from "./fixtures/e2e.fixture";
import type { E2EGlobalViewerMembership } from "./fixtures/e2eWithGlobalViewerMembership.fixture";
import type { Browser } from "@playwright/test";

type PrivateMapOptions = {
  browser: Browser;
  baseURL: string | undefined;
  e2eWorkerDb: E2EWorkerDb;
  e2eViewerMembership: E2EGlobalViewerMembership;
};

type Resources = {
  readableId?: string;
  dataset?: Awaited<ReturnType<typeof seedDatasetForMap>>;
  mapId?: string;
  id?: string;
  role?: Awaited<ReturnType<typeof assignE2ESecondaryMemberBuiltinRoleGroup>>;
};

type SetupOptions = PrivateMapOptions & {
  admin: ReturnType<typeof createSupabaseAdminClient>;
  resources: Resources;
};

async function _prepareMapDatasets({
  browser,
  baseURL,
  e2eWorkerDb,
  e2eViewerMembership,
  admin,
  resources,
}: Readonly<SetupOptions>): Promise<{
  readableId: string;
  dataset: NonNullable<Resources["dataset"]>;
}> {
  const { workspaceId, viewerUserId } = e2eViewerMembership;
  await importCsvRows({
    browser,
    baseURL,
    e2eWorkerDb,
    fileName: "reader-map-readable.csv",
    rows: [{ latitude: 35.37, longitude: -119.02, cases: 7 }],
    onDatasetCreated: (created) => {
      resources.readableId = created;
    },
  });
  if (!resources.readableId) {
    throw new Error("Missing readable map dataset");
  }
  resources.role = await assignE2ESecondaryMemberBuiltinRoleGroup({
    supabaseAdminClient: admin,
    workspaceId,
    viewerUserId,
    builtinName: "Global Editor",
  });
  const dataset = await seedDatasetForMap({
    admin,
    workspaceId,
    ownerEmail: e2eWorkerDb.primaryUser.email,
    name: "Private map source",
  });
  resources.dataset = dataset;
  await admin
    .from("datasets")
    .update({ is_restricted: true })
    .eq("id", dataset.id)
    .throwOnError();
  return { readableId: resources.readableId, dataset };
}

type ReadableSource = Pick<
  SetupOptions,
  "admin" | "e2eWorkerDb" | "e2eViewerMembership"
> & {
  readableId: string;
};
async function _shareReadableDataset({
  admin,
  e2eWorkerDb,
  e2eViewerMembership,
  readableId,
}: Readonly<ReadableSource>): Promise<void> {
  const { workspaceId, viewerUserId } = e2eViewerMembership;
  await admin
    .from("resource_shares")
    .insert({
      resource_type: "dataset",
      resource_id: readableId,
      workspace_id: workspaceId,
      principal_type: "user",
      principal_id: viewerUserId,
      role: "viewer",
    })
    .throwOnError();
  const viewer = await createE2ESupabaseViewerClient(e2eWorkerDb.secondaryUser);
  const { data: readableRows, error: readError } = await viewer.storage
    .from(WORKSPACES_STORAGE_BUCKET)
    .download(
      getDatasetParquetObjectPath({ workspaceId, datasetId: readableId }),
    );
  expect(readError).toBeNull();
  expect(readableRows?.size).toBeGreaterThan(0);
}

type SeedOptions = ReadableSource & {
  resources: Resources;
  dataset: NonNullable<Resources["dataset"]>;
};
function _makePrivateMapDraft(
  mapId: string,
): ReturnType<typeof makeEmptyDraftDocument> {
  const document = makeEmptyDraftDocument();
  document.blocks = [
    {
      type: "gadget",
      id: "private-map",
      kind: "map",
      name: "Confidential map title",
      height: 360,
      settings: {
        mapId,
        view: { type: "saved" },
        showLegend: true,
        isInteractive: true,
      },
    },
  ];
  return document;
}

async function _seedSharedMapDraft({
  admin,
  e2eWorkerDb,
  e2eViewerMembership,
  readableId,
  resources,
  dataset,
}: Readonly<SeedOptions>): Promise<string> {
  const { workspaceId, viewerUserId } = e2eViewerMembership;
  const mapId = await seedAvaMap({
    admin,
    workspaceId,
    ownerEmail: e2eWorkerDb.primaryUser.email,
    name: "Private source map",
    sourceDataset: dataset,
    additionalSourceDatasets: [
      { ...dataset, id: readableId, name: "Readable map source" },
    ],
  });
  resources.mapId = mapId;
  const document = _makePrivateMapDraft(mapId);
  const id = await seedDataPageWithDraft({
    admin,
    workspaceId,
    ownerEmail: e2eWorkerDb.primaryUser.email,
    document,
  });
  resources.id = id;
  await admin
    .from("resource_shares")
    .insert({
      resource_type: "data_page",
      resource_id: id,
      workspace_id: workspaceId,
      principal_type: "user",
      principal_id: viewerUserId,
      role: "editor",
    })
    .throwOnError();
  return id;
}

async function _cleanUpPrivateMap({
  admin,
  e2eViewerMembership,
  resources,
}: Readonly<
  Pick<SetupOptions, "admin" | "e2eViewerMembership" | "resources">
>): Promise<void> {
  const { workspaceId, viewerUserId } = e2eViewerMembership;
  const { id, mapId, dataset, readableId, role } = resources;
  if (id) {
    await admin
      .from("resource_shares")
      .delete()
      .eq("resource_type", "data_page")
      .eq("resource_id", id)
      .eq("principal_id", viewerUserId);
    await deleteDataPagesByIds({ admin, dataPageIds: [id] });
  }
  if (mapId) {
    await deleteMapsByIds({ admin, mapIds: [mapId] });
  }
  if (dataset) {
    await deleteDatasetFixture({
      admin,
      workspaceId,
      datasetId: dataset.id,
    });
  }
  if (readableId) {
    await deleteDatasetFixture({
      admin,
      workspaceId,
      datasetId: readableId,
    });
  }
  if (role) {
    await restoreE2ESecondaryMemberRoleGroup({
      supabaseAdminClient: admin,
      workspaceId,
      viewerUserId,
      ...role,
    });
  }
}

/** A reader's map is drawn only after every dataset in it has been checked. */
export async function verifyPrivateMapAccess(
  options: Readonly<PrivateMapOptions>,
): Promise<void> {
  const { browser, baseURL, e2eWorkerDb } = options;
  const admin = createSupabaseAdminClient();
  const resources: Resources = {};
  const setup = { ...options, admin, resources };
  try {
    const { dataset, readableId } = await _prepareMapDatasets(setup);
    await _shareReadableDataset({ ...setup, readableId });
    const id = await _seedSharedMapDraft({ ...setup, readableId, dataset });
    const datasetIds = [dataset.id, readableId];
    await withDataPageContext({
      browser,
      baseURL,
      run: async (context) => {
        await replicateReadableMapDataset({ context, e2eWorkerDb, readableId });
        const check = { context, e2eWorkerDb, datasetIds, id };
        await checkPrivateDraftMap(check);
        await checkPrivateEditorMap(check);
      },
    });
  } finally {
    await _cleanUpPrivateMap(setup);
  }
}
