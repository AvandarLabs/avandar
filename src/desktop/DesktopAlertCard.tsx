import { Trans } from "@lingui/react/macro";
import { Alert, Button, Group, Stack, Text } from "@mantine/core";
import { IconAlertCircle, IconRefresh } from "@tabler/icons-react";
import type { ReactNode } from "react";

type Props = {
  title: ReactNode;
  description: ReactNode;
  isRetrying?: boolean;
  onRetry?: () => void;
};

/**
 * Renders a localized desktop failure alert with plain-language guidance and
 * an optional Retry button shown only for temporary failures.
 *
 * Used by `DesktopPartAlert` and `DesktopHandshakeRecovery`.
 */
export function DesktopAlertCard({
  title,
  description,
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
              <Trans>Retry</Trans>
            </Button>
          </Group>
        ) : null}
      </Stack>
    </Alert>
  );
}
