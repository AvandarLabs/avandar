import { useMemo, useSyncExternalStore } from "react";
import { ColumnSharingStorage } from "@/components/ChatPanel/ColumnSharingStore/ColumnSharingStorage";
import { ColumnSharingStore } from "@/components/ChatPanel/ColumnSharingStore/ColumnSharingStore";
import type {
  ColumnSharingIdentity,
  SharedDataset,
} from "@/components/ChatPanel/ColumnSharingStore/ColumnSharingStore";

/**
 * The datasets the person shares columns of. Re-renders on any change.
 * Used by `useStopSharing` to show the chat menu's current agreements.
 */
export function useSharedDatasets(
  identity: ColumnSharingIdentity | undefined,
): readonly SharedDataset[] {
  const raw = useSyncExternalStore(ColumnSharingStore.subscribe, () => {
    return identity
      ? JSON.stringify(ColumnSharingStore.listSharedDatasets(identity))
      : null;
  });
  return useMemo(() => {
    return ColumnSharingStorage.parseAgreements(raw ?? undefined);
  }, [raw]);
}
