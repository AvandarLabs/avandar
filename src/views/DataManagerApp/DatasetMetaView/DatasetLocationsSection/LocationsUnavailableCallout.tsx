import { Callout } from "@avandar/ui";
import { useLingui } from "@lingui/react/macro";
import { Button, Group } from "@mantine/core";
import { IconAlertCircle } from "@tabler/icons-react";
import type { ReactNode } from "react";

type Props = {
  /** Reads again what could not be read. */
  onRetry: () => void;
};

/**
 * Says in `CurrentDatasetLocations` that a dataset's locations could not be
 * read, so that no one takes it for a dataset without any.
 */
export function LocationsUnavailableCallout({
  onRetry,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  return (
    <Callout
      color="danger"
      icon={<IconAlertCircle size={20} aria-hidden />}
      title={t`The locations of this dataset could not be read`}
      // Order 5 nests the callout under the section's heading.
      titleOrder={5}
      titleSize="sm"
      message={t`Check your internet connection, then try again.`}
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
