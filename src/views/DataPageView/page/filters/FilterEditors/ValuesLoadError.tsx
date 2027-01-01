import { Trans } from "@lingui/react/macro";
import { Button, Stack, Text } from "@mantine/core";
import type { ReactNode } from "react";

/** Says that a filter's values could not load, and offers to try again. */
export function ValuesLoadError({
  label,
  onRetry,
}: Readonly<{ label: string; onRetry: () => void }>): ReactNode {
  return (
    <Stack gap="xs" align="flex-start" role="alert">
      <Text size="sm">
        <Trans>
          The values of {label} could not load. Check your internet connection,
          then try again.
        </Trans>
      </Text>
      <Button variant="default" size="compact-sm" onClick={onRetry}>
        <Trans>Try again</Trans>
      </Button>
    </Stack>
  );
}
