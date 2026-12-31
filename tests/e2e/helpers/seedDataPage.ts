import { DataPageSeedHelpers } from "./DataPageSeedHelpers";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { SupabaseClient } from "@supabase/supabase-js";

type SeedDataPageOptions = {
  admin: SupabaseClient;
  workspaceId: string;
  ownerEmail: string;
  name: string;
  /** Sets `is_restricted`; defaults to `false`. */
  isRestricted?: boolean;
} & (
  | {
      /** Draft is the default fixture visibility. */
      visibility?: "draft";
      snapshotRevision?: undefined;
    }
  | {
      /** A committed audience requires the matching snapshot generation. */
      visibility: Exclude<DataPage.Visibility, "draft">;
      snapshotRevision: string;
    }
);

/**
 * Inserts a blank data page owned by the given user. Returns the new data page
 * id so the test can assert against it later. Lighter than
 * `createDataPageWithDataVizBlock` because it skips the DataViz seed; intended
 * for tests that exercise the "save to data page" flow against pre-existing
 * empty data pages.
 */
export async function seedDataPage(
  options: Readonly<SeedDataPageOptions>,
): Promise<string> {
  const {
    admin,
    workspaceId,
    ownerEmail,
    name,
    isRestricted = false,
  } = options;
  const owner = await DataPageSeedHelpers.getOwner({
    admin,
    ownerEmail,
    workspaceId,
  });
  const dataPageSeed = {
    admin,
    config: DataPageSeedHelpers.makeDataPageConfigFromContent({
      content: [],
      title: name,
    }),
    failureMessage: "Failed to seed dashboard",
    isRestricted,
    missingRowMessage: "Dashboard seed returned no row",
    name,
    owner,
    slug: `e2e-seed-${crypto.randomUUID().slice(0, 8)}`,
    workspaceId,
  };
  if (options.visibility === undefined || options.visibility === "draft") {
    return DataPageSeedHelpers.insertDataPage({
      ...dataPageSeed,
      visibility: "draft",
    });
  }
  const snapshotRevision = options.snapshotRevision;
  if (snapshotRevision === undefined) {
    throw new Error("Committed dashboard seeds require a snapshot revision");
  }
  return DataPageSeedHelpers.insertDataPage({
    ...dataPageSeed,
    snapshotRevision,
    visibility: options.visibility,
  });
}

/**
 * Deletes data pages by ID on a best-effort basis, for example during E2E
 * teardown of data pages created by a test. Warns if deletion fails.
 */
export async function deleteDataPagesByIds(
  options: Readonly<{
    admin: SupabaseClient;
    dataPageIds: readonly string[];
  }>,
): Promise<void> {
  if (options.dataPageIds.length === 0) {
    return;
  }
  const { error } = await options.admin
    .from("data_pages")
    .delete()
    .in("id", options.dataPageIds);
  if (error) {
    console.warn(`[e2e] dashboard cleanup: ${error.message}`);
  }
}

/**
 * Deletes every data page in a workspace owned by the given user.
 * Used to pre-clean state for tests that assert the "no data pages" path.
 */
export async function deleteAllDataPagesForOwner(
  options: Readonly<{
    admin: SupabaseClient;
    workspaceId: string;
    ownerEmail: string;
  }>,
): Promise<void> {
  const { data: ownerUserIdRaw, error: lookupError } = await options.admin.rpc(
    "util__get_user_id_by_email",
    {
      p_email: options.ownerEmail,
    },
  );
  if (lookupError) {
    throw new Error(`owner lookup failed: ${lookupError.message}`);
  }
  const ownerUserId = ownerUserIdRaw as string;

  const { error: deleteError } = await options.admin
    .from("data_pages")
    .delete()
    .eq("workspace_id", options.workspaceId)
    .eq("owner_id", ownerUserId);
  if (deleteError) {
    throw new Error(`dashboard delete failed: ${deleteError.message}`);
  }
}
