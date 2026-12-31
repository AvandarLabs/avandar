import { Trans } from "@lingui/react/macro";
import { Alert, Button, Group, Stack, Text } from "@mantine/core";
import { IconAlertCircle, IconRefresh } from "@tabler/icons-react";
import type { ReactNode } from "react";

type Props = {
  title: ReactNode;
  description: ReactNode;
  /** One more paragraph below the description. */
  note?: ReactNode;
  actionLabel?: ReactNode;
  isRetrying?: boolean;
  onRetry?: () => void;
};

/**
 * Renders a localized desktop failure alert with plain-language guidance and
 * an optional action button defaulting to Retry for temporary failures.
 *
 * Used by the alerts of the desktop window, for example `DesktopPartAlert` and
 * `BrowserLogin`.
 */
export function DesktopAlertCard({
  title,
  description,
  note,
  actionLabel,
  isRetrying = false,
  onRetry,
}: Props): ReactNode {
  return (
    <Alert
      color="danger"
      variant="light"
      radius="sm"
      role="alert"
      icon={<IconAlertCircle size={20} aria-hidden="true" />}
      title={title}
    >
      <Stack gap="sm">
        <Text size="sm">{description}</Text>
        {note ? <Text size="sm">{note}</Text> : null}
        {onRetry ? (
          <Group justify="flex-start" align="center" wrap="wrap" gap="sm">
            <Button
              type="button"
              variant="default"
              size="xs"
              radius="sm"
              loading={isRetrying}
              leftSection={<IconRefresh size={14} aria-hidden="true" />}
              onClick={onRetry}
            >
              {actionLabel ?? <Trans>Retry</Trans>}
            </Button>
          </Group>
        ) : null}
      </Stack>
    </Alert>
  );
}
