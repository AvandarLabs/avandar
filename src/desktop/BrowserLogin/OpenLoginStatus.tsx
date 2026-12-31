import { Trans } from "@lingui/react/macro";
import { Stack, Text } from "@mantine/core";
import type { ReactNode } from "react";

type Props = Readonly<{ isWaiting: boolean }>;

/** Says what an open sign-in is doing and what the person can do about it. */
export function OpenLoginStatus({ isWaiting }: Props): ReactNode {
  return (
    <Stack gap="xxs" role="status">
      <Text fw={600}>
        {isWaiting ? (
          <Trans>Waiting for the browser</Trans>
        ) : (
          <Trans>Finishing your sign-in</Trans>
        )}
      </Text>
      <Text size="sm">
        {isWaiting ? (
          <Trans>
            Sign in on the page that opened in your browser. Avandar then signs
            you in here.
          </Trans>
        ) : (
          <Trans>
            You are done in the browser. Avandar is signing you in on this
            computer.
          </Trans>
        )}
      </Text>
      {isWaiting ? (
        // Dimmed text has too little contrast on this white card for a
        // step the person may need.
        <Text size="sm" c="neutral.6">
          <Trans>
            If the browser does not bring you back, select Open Avandar on that
            page. If you closed the page, select Try again to open a new one.
          </Trans>
        </Text>
      ) : null}
    </Stack>
  );
}
