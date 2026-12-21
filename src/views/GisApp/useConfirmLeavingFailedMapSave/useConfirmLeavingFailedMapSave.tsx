import { useLingui } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import { modals } from "@mantine/modals";
import { useBlocker } from "@tanstack/react-router";
import type { MapSaveState } from "@/views/GisApp/useAvaMapEditor/useAvaMapEditor";

/**
 * Asks before an in-app navigation leaves a map whose latest save failed.
 *
 * An unsaved or in-flight edit needs no prompt, because the editor flushes it
 * when it unmounts. A failed save would most likely fail again there, so
 * leaving would drop the change on screen without a word. Page unloads are
 * covered separately by the editor's `beforeunload` warning.
 */
export function useConfirmLeavingFailedMapSave(saveState: MapSaveState): void {
  const { t } = useLingui();
  useBlocker({
    disabled: saveState !== "failed",
    enableBeforeUnload: false,
    shouldBlockFn: () => {
      return new Promise<boolean>((resolve) => {
        modals.openConfirmModal({
          title: t`Leave without saving?`,
          children: (
            <Text size="sm">
              {t`Your latest map changes could not be saved. If you leave now, they will be lost.`}
            </Text>
          ),
          labels: {
            confirm: t`Leave without saving`,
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
  });
}
