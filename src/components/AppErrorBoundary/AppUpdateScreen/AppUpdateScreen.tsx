import { noop } from "@avandar/utils";
import { Modal } from "@mantine/core";
import { useEffect, useState, useSyncExternalStore } from "react";
import { AppUpdateStatusBody } from "@/components/AppErrorBoundary/AppUpdateScreen/AppUpdateStatusBody";
import { useAppUpdateDialogIsolation } from "@/components/AppErrorBoundary/AppUpdateScreen/useAppUpdateDialogIsolation";
import { APP_UPDATE_Z_INDEX } from "@/config/Theme";
import { AppUpdateWait } from "@/lib/offline/AppUpdateWait/AppUpdateWait";
import type { ReactNode } from "react";

/**
 * Covers the mounted app while an update finishes, allowing ongoing work to
 * continue.
 */
export function AppUpdateScreen(): ReactNode {
  const [dialogNode, setDialogNode] = useState<HTMLElement | null>(null);
  const status = useSyncExternalStore(
    AppUpdateWait.subscribe,
    AppUpdateWait.getStatus,
  );
  useEffect(function resumeEarlierWait() {
    AppUpdateWait.resume();
  }, []);
  useAppUpdateDialogIsolation({ dialogNode, status });
  const onTryAgain = () => {
    dialogNode?.focus({ preventScroll: true });
    AppUpdateWait.tryAgain();
  };
  if (status === "idle") {
    return null;
  }
  return (
    <Modal.Root
      opened
      portalProps={{ reuseTargetNode: false }}
      fullScreen
      onClose={noop}
      closeOnEscape={false}
      closeOnClickOutside={false}
      zIndex={APP_UPDATE_Z_INDEX}
      transitionProps={{ duration: 0 }}
    >
      <Modal.Content
        ref={setDialogNode}
        tabIndex={-1}
        data-mantine-stop-propagation="true"
      >
        <Modal.Body>
          <AppUpdateStatusBody status={status} onTryAgain={onTryAgain} />
        </Modal.Body>
      </Modal.Content>
    </Modal.Root>
  );
}
