import { Trans } from "@lingui/react/macro";
import { Alert, Button, Group, Stack, Text, Title } from "@mantine/core";
import { IconAlertCircle, IconRefresh } from "@tabler/icons-react";
import css from "./DesktopStart.module.css";
import type { DesktopDiagnosticCode } from "./hostEventReconciler";
import type { ReactNode } from "react";

type Props = {
  title: ReactNode;
  description: ReactNode;
  diagnosticCode: DesktopDiagnosticCode;
  isRetrying: boolean;
  onRetry: () => void;
};

/**
 * Renders a localized desktop failure alert with a safe diagnostic code and a
 * Retry action button.
 *
 * Used by `DesktopPartAlert` and `DesktopHandshakeRecovery`.
 */
export function DesktopAlertCard({
  title,
  description,
  diagnosticCode,
  isRetrying,
  onRetry,
}: Props): ReactNode {
  return (
    <Alert
      color="danger"
      variant="light"
      radius="sm"
      role="alert"
      icon={<IconAlertCircle size={20} aria-hidden="true" />}
      title={<Title order={2} size="sm" fw={600}>{title}</Title>}
    >
      <Stack gap="sm">
        <Text size="sm">{description}</Text>
        <Group justify="space-between" align="center" wrap="wrap" gap="sm">
          <Text size="xs" c="dimmed">
            <Trans>
              Diagnostic code:{" "}
              <span className={css.diagnosticCode}>{diagnosticCode}</span>
            </Trans>
          </Text>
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
      </Stack>
    </Alert>
  );
}
