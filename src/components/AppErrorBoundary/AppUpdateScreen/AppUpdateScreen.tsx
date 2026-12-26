import { noop } from "@avandar/utils";
import { Trans } from "@lingui/react/macro";
import { Button, Center, Modal, Stack, Text } from "@mantine/core";
import {
  useEffect,
  useLayoutEffect,
  useState,
  useSyncExternalStore,
} from "react";
import { APP_UPDATE_Z_INDEX } from "@/config/Theme";
import { AppUpdateWait } from "@/lib/offline/AppUpdateWait/AppUpdateWait";

function _AppUpdateStatusBody(
  props: Readonly<{
    status: "waiting" | "held" | "stopped";
    onTryAgain: () => void;
  }>,
): React.ReactNode {
  const { status, onTryAgain } = props;
  return (
    <Center mih="90dvh">
      <Stack align="center" gap="md" maw={440}>
        <Modal.Title fz="h3" fw={600} ta="center">
          <Trans>Avandar is being updated</Trans>
        </Modal.Title>
        <Text c="dimmed" size="sm" ta="center" role="status">
          {status === "waiting" ? (
            <Trans>
              This usually takes a few minutes. The page will reload by itself
              when it's ready.
            </Trans>
          ) : (
            <Trans>
              This is taking longer than usual. You can try again now, or come
              back later.
            </Trans>
          )}
        </Text>
        {status !== "waiting" ? (
          <Button onClick={onTryAgain}>
            <Trans>Try again</Trans>
          </Button>
        ) : null}
      </Stack>
    </Center>
  );
}

function _markBackgroundInert(dialog: HTMLElement): () => void {
  const portal = Array.from(document.body.children).find((child) => {
    return child.contains(dialog);
  });
  const changed = Array.from(document.body.children).filter(
    (child): child is HTMLElement => {
      return child instanceof HTMLElement && child !== portal && !child.inert;
    },
  );
  changed.forEach((child) => {
    child.inert = true;
  });
  return () => {
    changed.forEach((child) => {
      child.inert = false;
    });
  };
}

function _suppressDocumentHotkeys(): () => void {
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Tab") {
      event.stopPropagation();
    }
  };
  document.body.addEventListener("keydown", onKeyDown);
  return () => {
    document.body.removeEventListener("keydown", onKeyDown);
  };
}

function useAppUpdateDialogIsolation(
  options: Readonly<{
    dialogNode: HTMLElement | null;
    status: ReturnType<typeof AppUpdateWait.getStatus>;
  }>,
): void {
  const { dialogNode, status } = options;
  useLayoutEffect(() => {
    if (
      dialogNode !== null &&
      status !== "idle" &&
      !dialogNode.contains(document.activeElement)
    ) {
      dialogNode.focus({ preventScroll: true });
    }
  }, [dialogNode, status]);
  useLayoutEffect(() => {
    if (dialogNode === null) {
      return;
    }
    const restore = _markBackgroundInert(dialogNode);
    const unsuppress = _suppressDocumentHotkeys();
    return () => {
      restore();
      unsuppress();
    };
  }, [dialogNode]);
}

/**
 * Covers the mounted app while an update finishes, allowing ongoing work to
 * continue.
 */
export function AppUpdateScreen(): React.ReactNode {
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
      <Modal.Content ref={setDialogNode} tabIndex={-1}>
        <Modal.Body>
          <_AppUpdateStatusBody status={status} onTryAgain={onTryAgain} />
        </Modal.Body>
      </Modal.Content>
    </Modal.Root>
  );
}
