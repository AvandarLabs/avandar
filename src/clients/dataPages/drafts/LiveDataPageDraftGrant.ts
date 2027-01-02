import { createServerApiClient } from "$/ServerApiClient/createServerApiClient";
import type { DataPage } from "$/models/DataPage/DataPage";

async function _canReadPage(dataPageId: DataPage.Id): Promise<boolean> {
  const allowed = await createServerApiClient().rpc<boolean>(
    "util__auth_user_may_select_data_page",
    { p_data_page_id: dataPageId },
  );
  return allowed === true;
}

async function _hasAuthorGrant(dataPageId: DataPage.Id): Promise<boolean> {
  const allowed = await createServerApiClient().rpc<boolean>(
    "data_pages__auth_user_has_draft_grant",
    { p_data_page_id: dataPageId },
  );
  return allowed === true;
}

async function _hasDraftGrant(dataPageId: DataPage.Id): Promise<boolean> {
  const [mayReadPage, hasDraftGrant] = await Promise.all([
    _canReadPage(dataPageId),
    _hasAuthorGrant(dataPageId),
  ]);
  return mayReadPage && hasDraftGrant;
}

/** Checks live page and draft access before opening a local draft. */
export const LiveDataPageDraftGrant = {
  /** Checks whether the signed-in account can currently see the page. */
  canReadPage: _canReadPage,
  /**
   * Checks the ownership, settings, or sharing grant required to read a draft.
   */
  hasAuthorGrant: _hasAuthorGrant,
  /**
   * Verifies access to a saved page and its draft before opening a local copy.
   */
  hasDraftGrant: _hasDraftGrant,
};
