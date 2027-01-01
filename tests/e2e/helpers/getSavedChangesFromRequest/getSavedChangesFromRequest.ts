import type { SyncChange } from "@avandar/sync";
import type { Request } from "@playwright/test";

/**
 * Gets the record changes that a page request saves, and none for any other
 * request. Every save of the web app has the same path, so only its body names
 * the tables. Use it to count or to refuse the saves of one table, for example
 * to check that a click creates exactly one map.
 */
export function getSavedChangesFromRequest(
  request: Readonly<Pick<Request, "url" | "postData">>,
): readonly SyncChange[] {
  const body = request.postData();
  const { pathname } = new URL(request.url());
  if (body === null || !pathname.endsWith("/rest/v1/rpc/sync_apply")) {
    return [];
  }
  const { p_request: save } = JSON.parse(body) as {
    p_request?: { changes?: readonly SyncChange[] };
  };
  return save?.changes ?? [];
}
