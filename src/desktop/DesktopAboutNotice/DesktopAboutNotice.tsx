import { Trans } from "@lingui/react/macro";
import { Button, Group, Stack, Text } from "@mantine/core";
import css from "./DesktopAboutNotice.module.css";
import type { ReactNode } from "react";

type Props = {
  onDismiss: () => void;
};

/**
 * Dismissible notice shown when the user picks About from the native menu.
 * Rendered by `DesktopStart`.
 */
export function DesktopAboutNotice({ onDismiss }: Props): ReactNode {
  return (
    <section role="status" aria-live="polite" className={css.aboutNotice}>
      <Group justify="space-between" align="center" gap="sm" wrap="wrap">
        <Stack gap={2}>
          <Text size="sm" fw={600}>
            <Trans>About Avandar</Trans>
          </Text>
          <Text size="xs" c="dimmed">
            <Trans>
              Avandar Desktop is running locally. Full version details open once
              the workspace is ready.
            </Trans>
          </Text>
        </Stack>
        <Button
          type="button"
          variant="default"
          size="xs"
          radius="sm"
          onClick={onDismiss}
        >
          <Trans>Dismiss</Trans>
        </Button>
      </Group>
    </section>
  );
}
