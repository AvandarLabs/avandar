import { useLingui } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import { modals } from "@mantine/modals";
import { useBlocker } from "@tanstack/react-router";
import { useCallback } from "react";
import type { MapSaveStatus } from "@/views/GisApp/useAvaMapEditor/useAvaMapEditor";
import type { ShouldBlockFn } from "@tanstack/react-router";

/**
 * Asks before an in-app navigation leaves a map whose latest save failed.
 *
 * An unsaved or in-flight edit needs no prompt, because the editor flushes it
 * when it unmounts. A failed save would most likely fail again there, so
 * leaving would drop the change on screen without a word. Page unloads are
 * covered separately by the editor's `beforeunload` warning. The prompt stays
 * up through later edits and retries until a save succeeds, and never shows
 * for a user who cannot edit the map.
 */
export function useConfirmLeavingFailedMapSave(
  saveStatus: Readonly<MapSaveStatus>,
): void {
  const { t } = useLingui();
  const shouldBlockFn = useCallback<ShouldBlockFn>(
    ({ current: currentLocation, next: nextLocation }) => {
      if (currentLocation.pathname === nextLocation.pathname) {
        return false;
      }
      return new Promise<boolean>((resolve) => {
        modals.openConfirmModal({
          title: t`Leave this map?`,
          children: (
            <Text size="sm">
              {t`Your latest map changes could not be saved. If you leave now, they may be lost.`}
            </Text>
          ),
          labels: {
            confirm: t`Leave anyway`,
            cancel: t`Stay on this map`,
          },
          confirmProps: { color: "danger" },
          // Confirming also closes the modal, so it resolves before onClose
          // and the navigation goes ahead. Any other close keeps the author
          // on the map.
          onConfirm: () => {
            resolve(false);
          },
          onClose: () => {
            resolve(true);
          },
        });
      });
    },
    [t],
  );
  useBlocker({
    disabled:
      saveStatus.failureReason === undefined ||
      saveStatus.failureReason === "permission",
    enableBeforeUnload: false,
    shouldBlockFn,
  });
}
