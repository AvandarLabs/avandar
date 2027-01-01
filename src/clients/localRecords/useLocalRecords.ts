import { noop } from "@avandar/utils";
import { useCallback, useEffect, useSyncExternalStore } from "react";
import { LocalRecordCaches } from "@/clients/localRecords/LocalRecordCaches";
import type { LocalRecordCacheStatus } from "@/clients/localRecords/createLocalRecordCache";

type LocalRecordsState = {
  status: LocalRecordCacheStatus;
  /** Reads the records again after a failure. */
  retry: () => void;
};

/**
 * Loads a person's chats and drafts of one workspace and keeps them readable
 * while the component is mounted. Wait for `ready` before showing them: until
 * then an absent record is not known to be absent.
 *
 * Without a person or a workspace there is nothing to load, and the status
 * stays `loading`.
 */
export function useLocalRecords(
  owner: Readonly<{ workspaceId: string; userId: string }>,
): LocalRecordsState {
  const { workspaceId, userId } = owner;
  const hasOwner = workspaceId.length > 0 && userId.length > 0;
  const status = useSyncExternalStore(
    LocalRecordCaches.subscribeToStatus,
    () => {
      return hasOwner
        ? LocalRecordCaches.getStatus({ workspaceId, userId })
        : "loading";
    },
  );
  useEffect(
    function openRecords() {
      return hasOwner
        ? LocalRecordCaches.open({ workspaceId, userId })
        : undefined;
    },
    [hasOwner, userId, workspaceId],
  );
  const retry = useCallback(() => {
    if (hasOwner) {
      LocalRecordCaches.load({ workspaceId, userId }).catch(noop);
    }
  }, [hasOwner, userId, workspaceId]);
  return { status, retry };
}
