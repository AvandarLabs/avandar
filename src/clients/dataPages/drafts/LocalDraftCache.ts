import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { QueryClient } from "@tanstack/react-query";

// The service worker publishes to the same channel after its cache write.
const CHANNEL_NAME = "avandar:data-page-offline-copy";

type LocalDraftChange = { accountId: string; dataPageId: string };

function _queryKey({
  workspaceId,
  accountId,
}: Readonly<{
  workspaceId: Workspace.Id;
  accountId: User.Id | undefined;
}>): readonly ["local-drafts", Workspace.Id, User.Id | undefined] {
  return ["local-drafts", workspaceId, accountId] as const;
}

function _invalidate({
  queryClient,
  queryKey,
}: Readonly<{
  queryClient: QueryClient;
  queryKey: ReturnType<typeof _queryKey>;
}>): void {
  const scope = { queryKey, exact: true };
  void queryClient.cancelQueries(scope);
  void queryClient.invalidateQueries(scope);
}

function _announceSave(
  change: Readonly<{ accountId: User.Id; dataPageId: DataPage.Id }>,
): void {
  if (
    typeof window === "undefined" ||
    typeof BroadcastChannel === "undefined"
  ) {
    return;
  }
  try {
    const channel = new BroadcastChannel(CHANNEL_NAME);
    try {
      channel.postMessage(change);
    } finally {
      channel.close();
    }
  } catch {
    // A list can still rescan CacheStorage when focused or reopened.
  }
}

function _observe(
  onChange: (change: Readonly<LocalDraftChange>) => void,
): (() => void) | undefined {
  if (typeof BroadcastChannel === "undefined") {
    return undefined;
  }
  try {
    const channel = new BroadcastChannel(CHANNEL_NAME);
    channel.onmessage = ({ data }: MessageEvent<unknown>) => {
      if (
        data &&
        typeof data === "object" &&
        "accountId" in data &&
        "dataPageId" in data &&
        typeof data.accountId === "string" &&
        typeof data.dataPageId === "string"
      ) {
        onChange({ accountId: data.accountId, dataPageId: data.dataPageId });
      }
    };
    return () => {
      channel.close();
    };
  } catch {
    return undefined;
  }
}

/**
 * Connects workspace draft saves and service worker writes to the page list.
 */
export const LocalDraftCache = {
  /**
   * Identifies the local draft scan for one workspace and signed-in account.
   */
  queryKey: _queryKey,
  /**
   * Rescans the cache and prevents a superseded in-flight scan from winning.
   */
  invalidate: _invalidate,
  /** Announces a confirmed revision to open page lists. */
  announceSave: _announceSave,
  /** Observes changes to the shared revision markers and draft responses. */
  observe: _observe,
};
