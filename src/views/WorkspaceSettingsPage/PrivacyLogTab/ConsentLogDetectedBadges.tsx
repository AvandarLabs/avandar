import { Trans } from "@lingui/react/macro";
import { Badge, Group, Text } from "@mantine/core";
import type { ReactNode } from "react";

type Props = {
  detectedPii: readonly string[];
  detectedBias: readonly string[];
};

/** Renders PII and bias detection badges for a consent row. */
export function ConsentLogDetectedBadges({
  detectedPii,
  detectedBias,
}: Props): ReactNode {
  const isClean = detectedPii.length === 0 && detectedBias.length === 0;
  return (
    <Group gap={4} wrap="wrap">
      {detectedPii.map((label) => {
        return (
          <Badge key={`pii-${label}`} size="xs" color="red" variant="light">
            {label}
          </Badge>
        );
      })}
      {detectedBias.map((label) => {
        return (
          <Badge key={`bias-${label}`} size="xs" color="blue" variant="light">
            {label}
          </Badge>
        );
      })}
      {isClean ? (
        <Text size="xs" c="dimmed">
          <Trans>(clean)</Trans>
        </Text>
      ) : null}
    </Group>
  );
}
