import { Trans } from "@lingui/react/macro";
import { Stack, Text } from "@mantine/core";
import { DiscoveryCustomFallback } from "./DiscoveryCustomFallback";
import { DiscoveryErrorAlert } from "./DiscoveryErrorAlert";
import { DiscoveryRecoveryActions } from "./DiscoveryRecoveryActions";
import type { ClarificationSubmitAnswer } from "../ClarificationAnswerModule/ClarificationAnswer";

type Props = {
  column: string;
  error?: string;
  queryPreview: string;
  onRetry?: () => void;
  onRequestDifferentDiscovery?: () => void;
  isRequestDifferentDiscoveryDisabled?: boolean;
  onSubmit: (answer: ClarificationSubmitAnswer) => void;
};

/**
 * Renders a fallback when discovery errors or returns no values. A failed
 * lookup is explained in plain language, with the technical message and the
 * lookup's SQL behind "Show details".
 */
export function DiscoveryUnavailableBody({
  column,
  error,
  queryPreview,
  onRetry,
  onRequestDifferentDiscovery,
  isRequestDifferentDiscoveryDisabled,
  onSubmit,
}: Readonly<Props>): React.ReactNode {
  return (
    <Stack gap="xs">
      {error ? (
        <DiscoveryErrorAlert error={error} queryPreview={queryPreview} />
      ) : (
        <Text size="xs" c="dimmed">
          <Trans>
            No values were returned from {column}. Describe what you need
            instead.
          </Trans>
        </Text>
      )}
      {error && (onRetry || onRequestDifferentDiscovery) ? (
        <DiscoveryRecoveryActions
          onRetry={onRetry}
          onRequestDifferentDiscovery={onRequestDifferentDiscovery}
          isRequestDifferentDiscoveryDisabled={
            isRequestDifferentDiscoveryDisabled
          }
        />
      ) : null}
      <DiscoveryCustomFallback onSubmit={onSubmit} />
    </Stack>
  );
}
