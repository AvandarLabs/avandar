import { useLingui } from "@lingui/react/macro";
import { Button, Center, Loader, Stack, Text } from "@mantine/core";
import { useChatSessionsLoad } from "@/components/ChatPanel/ChatSessionProvider/useChatSessions";
import type { ReactNode } from "react";

/**
 * Takes the place of the thread in `ChatPanel` until the chats on this device
 * can be shown. Tells a person whose chats cannot be read that they were not
 * loaded, so that it does not look as if they had none.
 */
export function ChatSessionsPlaceholder(): ReactNode {
  const { t } = useLingui();
  const { status, retry } = useChatSessionsLoad();
  return (
    <Center flex={1} p="md">
      {status === "failed" ? (
        <Stack role="alert" align="center" gap="xs" ta="center">
          <Text fw={600}>{t`Could not open the chats on this device`}</Text>
          <Text size="sm" c="neutral.7">
            {t`Try again. If it keeps failing, reload the page.`}
          </Text>
          <Button variant="default" size="xs" onClick={retry}>
            {t`Try again`}
          </Button>
        </Stack>
      ) : (
        <Loader
          type="dots"
          size="sm"
          color="neutral.5"
          role="status"
          aria-label={t`Loading your chats`}
        />
      )}
    </Center>
  );
}
