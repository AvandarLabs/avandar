import { Trans } from "@lingui/react/macro";
import { Button, Center, Modal, Stack, Text } from "@mantine/core";
import type { ReactNode } from "react";

type Props = {
  status: "waiting" | "held" | "stopped";
  onTryAgain: () => void;
};

/**
 * Renders the update status message and optional manual retry control inside
 * `AppUpdateScreen`.
 */
export function AppUpdateStatusBody({
  status,
  onTryAgain,
}: Readonly<Props>): ReactNode {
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
