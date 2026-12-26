import { noop } from "@avandar/utils";
import { Trans } from "@lingui/react/macro";
import { Button, Center, Modal, Stack, Text } from "@mantine/core";
import { useEffect, useSyncExternalStore } from "react";
import { APP_UPDATE_Z_INDEX } from "@/config/Theme";
import { AppUpdateWait } from "@/lib/offline/AppUpdateWait/AppUpdateWait";

/** Covers the mounted app while an update finishes, allowing ongoing work to continue. */
export function AppUpdateScreen(): React.ReactNode {
  const status = useSyncExternalStore(
    AppUpdateWait.subscribe,
    AppUpdateWait.getStatus,
  );
  useEffect(function resumeEarlierWait() {
    AppUpdateWait.resume();
  }, []);
  if (status === "idle") {
    return null;
  }
  return (
    <Modal.Root
      opened
      fullScreen
      onClose={noop}
      closeOnEscape={false}
      closeOnClickOutside={false}
      zIndex={APP_UPDATE_Z_INDEX}
      transitionProps={{ duration: 0 }}
    >
      <Modal.Content>
        <Modal.Body>
          <Center mih="90dvh">
            <Stack align="center" gap="md" maw={440}>
              <Modal.Title fz="h3" fw={600} ta="center">
                <Trans>Avandar is being updated</Trans>
              </Modal.Title>
              <Text c="dimmed" size="sm" ta="center" role="status">
                {status === "waiting" ? (
                  <Trans>
                    This usually takes a few minutes. The page will reload by
                    itself when it's ready.
                  </Trans>
                ) : (
                  <Trans>
                    This is taking longer than usual. You can try again now, or
                    come back later.
                  </Trans>
                )}
              </Text>
              {status !== "waiting" ? (
                <Button onClick={AppUpdateWait.tryAgain}>
                  <Trans>Try again</Trans>
                </Button>
              ) : null}
            </Stack>
          </Center>
        </Modal.Body>
      </Modal.Content>
    </Modal.Root>
  );
}
