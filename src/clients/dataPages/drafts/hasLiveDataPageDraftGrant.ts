import { createServerApiClient } from "$/ServerApiClient/createServerApiClient";
import type { DataPage } from "$/models/DataPage/DataPage";

/**
 * Checks whether the server currently lets the signed-in account see the page.
 */
export async function canReadLiveDataPage(
  dataPageId: DataPage.Id,
): Promise<boolean> {
  const allowed = await createServerApiClient().rpc<boolean>(
    "util__auth_user_may_select_data_page",
    { p_data_page_id: dataPageId },
  );
  return allowed === true;
}

/**
 * Checks the ownership, settings, or sharing grant required to read a draft.
 */
export async function hasLiveDataPageAuthorGrant(
  dataPageId: DataPage.Id,
): Promise<boolean> {
  const allowed = await createServerApiClient().rpc<boolean>(
    "data_pages__auth_user_has_draft_grant",
    { p_data_page_id: dataPageId },
  );
  return allowed === true;
}

/**
 * Verifies access to a saved page and its draft before opening a local copy.
 */
export async function hasLiveDataPageDraftGrant(
  dataPageId: DataPage.Id,
): Promise<boolean> {
  const [mayReadPage, hasDraftGrant] = await Promise.all([
    canReadLiveDataPage(dataPageId),
    hasLiveDataPageAuthorGrant(dataPageId),
  ]);
  return mayReadPage && hasDraftGrant;
}
