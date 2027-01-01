import { createServerApiClient } from "$/ServerApiClient/createServerApiClient";
import type { DataPage } from "$/models/DataPage/DataPage";

/** Verifies access to a saved page and its draft before opening a local copy. */
export async function hasLiveDataPageDraftGrant(
  dataPageId: DataPage.Id,
): Promise<boolean> {
  const server = createServerApiClient();
  const args = { p_data_page_id: dataPageId };
  const [mayReadPage, hasDraftGrant] = await Promise.all([
    server.rpc<boolean>("util__auth_user_may_select_data_page", args),
    server.rpc<boolean>("data_pages__auth_user_has_draft_grant", args),
  ]);
  return mayReadPage === true && hasDraftGrant === true;
}
