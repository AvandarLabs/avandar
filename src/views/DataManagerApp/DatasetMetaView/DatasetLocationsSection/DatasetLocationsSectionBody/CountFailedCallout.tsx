import { Callout } from "@avandar/ui";
import { useLingui } from "@lingui/react/macro";
import { Button, Group } from "@mantine/core";
import { IconAlertCircle } from "@tabler/icons-react";
import type { ReactNode } from "react";

type Props = {
  onRetry: () => void;
};

/**
 * Says that the addresses not located yet could not be counted, so that a
 * missing prompt is not taken to mean that every address was located.
 */
export function CountFailedCallout({ onRetry }: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  return (
    <Callout
      color="danger"
      icon={<IconAlertCircle size={20} aria-hidden />}
      title={t`The addresses could not be counted`}
      // Order 5 nests the callout under the section's heading.
      titleOrder={5}
      titleSize="sm"
      message={t`Try again in a moment, or reach out to support if it keeps happening.`}
      messageSize="sm"
    >
      <Group>
        <Button size="xs" variant="light" color="danger" onClick={onRetry}>
          {t`Try again`}
        </Button>
      </Group>
    </Callout>
  );
}
