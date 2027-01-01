import { LocalDatasetClient } from "@/clients/datasets/LocalDatasetClient/LocalDatasetClient";
import { ClarificationAuditEntryClient } from "@/clients/privacy/ClarificationAuditEntryClient/ClarificationAuditEntryClient";
import { ConsentAuditEntryClient } from "@/clients/privacy/ConsentAuditEntryClient/ConsentAuditEntryClient";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import type { Query } from "@tanstack/react-query";

/**
 * Tells whether a cached query was answered from the records on this
 * computer. Its answer belongs to the person who is signed in.
 */
function _isLocalRecordQuery(
  query: Readonly<Pick<Query, "queryKey">>,
): boolean {
  const [clientName] = query.queryKey;
  return [
    ClarificationAuditEntryClient,
    ConsentAuditEntryClient,
    LocalDatasetClient,
  ].some((client) => {
    return client.getClientName() === clientName;
  });
}

/**
 * The cached answers of the clients whose records stay on this computer.
 *
 * Keep them in memory only, and forget them when the signed-in person changes.
 */
export const LocalRecordQueries = {
  /** Tells whether a cached query was answered from local records. */
  includes: _isLocalRecordQuery,

  /**
   * Forgets every answer. A request in flight is dropped, and a query that is
   * on screen asks again for the person now signed in.
   */
  forgetAll: (): void => {
    AvaQueryClient.removeQueries({
      type: "inactive",
      predicate: _isLocalRecordQuery,
    });
    AvaQueryClient.resetQueries({ predicate: _isLocalRecordQuery });
  },
};
