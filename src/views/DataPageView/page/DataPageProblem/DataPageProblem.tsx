import { Trans } from "@lingui/react/macro";
import { Alert, Button, Stack, Text } from "@mantine/core";
import { IconAlertCircle } from "@tabler/icons-react";
import type { ReactNode } from "react";

type Props = { onRetry: () => void };

/** Lets the author retry a failed draft read without replacing the page. */
export function DataPageProblem({ onRetry }: Readonly<Props>): ReactNode {
  return (
    <Alert maw={560} m="xl" color="danger" icon={<IconAlertCircle size={20} />}>
      <Stack gap="sm" align="flex-start">
        <Text size="sm">
          <Trans>This page couldn't be loaded.</Trans>
        </Text>
        <Button variant="default" size="compact-sm" onClick={onRetry}>
          <Trans>Try again</Trans>
        </Button>
      </Stack>
    </Alert>
  );
}
