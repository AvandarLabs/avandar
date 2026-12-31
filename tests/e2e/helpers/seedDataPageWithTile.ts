import { DataPageSeedHelpers } from "./DataPageSeedHelpers";
import type { SupabaseClient } from "@supabase/supabase-js";

/** A data page holding one DataViz tile, seeded for a gadget reference. */
export type SeededDataPageWithTile = {
  dataPageId: string;
  tileId: string;
};

function _buildSeededDataVizTileConfig(options: {
  dataPageName: string;
  tileId: string;
  tilePrompt: string;
}): ReturnType<typeof DataPageSeedHelpers.makeDataPageConfigFromContent> {
  return DataPageSeedHelpers.makeDataPageConfigFromContent({
    title: options.dataPageName,
    content: [
      {
        type: "DataViz",
        props: {
          id: options.tileId,
          nlQuery: {
            prompt: options.tilePrompt,
            rawSql: "",
            generations: [],
          },
          vizType: "bar",
          // The data page loader upgrades every tile's viz config, so a
          // tile always has one, even before its chart has columns.
          vizConfig: { vizType: "bar", withLegend: false },
        },
      },
    ],
  });
}

type SeedDataPageWithTileOptions = {
  admin: SupabaseClient;
  workspaceId: string;
  ownerEmail: string;
  dataPageName: string;
  tileId: string;
  tilePrompt: string;
};

/**
 * Inserts a workspace-visible data page with one DataViz tile whose query has
 * a prompt but no SQL yet, so the tile renders without running a query. This
 * is pre-test setup: building a data page through the editor is covered by
 * the data page specs and is slow.
 */
export async function seedDataPageWithTile(
  options: Readonly<SeedDataPageWithTileOptions>,
): Promise<SeededDataPageWithTile> {
  const { admin, workspaceId, ownerEmail, dataPageName, tileId, tilePrompt } =
    options;
  const owner = await DataPageSeedHelpers.getOwner({
    admin,
    ownerEmail,
    workspaceId,
  });
  const config = _buildSeededDataVizTileConfig({
    dataPageName,
    tileId,
    tilePrompt,
  });
  const dataPageId = await DataPageSeedHelpers.insertDataPage({
    admin,
    config,
    failureMessage: "Failed to seed the dashboard with a tile",
    isRestricted: false,
    missingRowMessage: "Dashboard with a tile seed returned no row",
    name: dataPageName,
    owner,
    slug: `e2e-gadget-${crypto.randomUUID().slice(0, 8)}`,
    // A committed audience needs a snapshot generation. The preview reads
    // the data page row, so no snapshot file has to exist.
    snapshotRevision: crypto.randomUUID(),
    visibility: "workspace",
    workspaceId,
  });
  return { dataPageId, tileId };
}

/** Removes a seeded data page. Safe to call when seeding never finished. */
export async function deleteSeededDataPage(
  options: Readonly<{
    admin: SupabaseClient;
    dataPageId: string | undefined;
  }>,
): Promise<void> {
  if (!options.dataPageId) {
    return;
  }
  await options.admin
    .from("data_pages")
    .delete()
    .eq("id", options.dataPageId)
    .throwOnError();
}
