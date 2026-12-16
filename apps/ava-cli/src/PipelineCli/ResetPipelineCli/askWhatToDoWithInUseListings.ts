import { promptForInUseListingsChoice } from "@ava-cli/PipelineCli/ResetPipelineCli/resetPipelinePrompts";
import { printWarn } from "@ava-cli/utils/cliOutput/cliOutput";
import type { InUseListing } from "@ava-cli/PipelineCli/ResetPipelineCli/pipelineListingsRest";

/**
 * Asks what to do with the listings workspaces use, and resolves to the ids
 * of the workspace datasets to delete and the listings to keep.
 */
export async function askWhatToDoWithInUseListings(
  inUseListings: readonly InUseListing[],
): Promise<{ datasetIds: string[]; keepListingIds: string[] }> {
  const listingIds = [
    ...new Set(
      inUseListings.map((row) => {
        return row.catalog_listing_id;
      }),
    ),
  ];
  const workspaceCount = new Set(
    inUseListings.map((row) => {
      return row.workspace_id;
    }),
  ).size;
  printWarn(
    `${listingIds.length} of these listings are used by ` +
      `${inUseListings.length} dataset(s) in ${workspaceCount} workspace(s).`,
  );

  const choice = await promptForInUseListingsChoice(
    "What should happen to the listings that workspaces use?",
  );
  if (choice === "keep") {
    return { datasetIds: [], keepListingIds: listingIds };
  }
  return {
    datasetIds: inUseListings.map((row) => {
      return row.dataset_id;
    }),
    keepListingIds: [],
  };
}
