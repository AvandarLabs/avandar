import { Button, Group, Text } from "@mantine/core";
import type { ReactNode } from "react";

type Props = {
  label: string;
  actionLabel: string;
  onChangeLocation: () => void;
};

/** Shows PlaceForm's picked location with its change-location action. */
export function PlaceLocationHeader(options: Readonly<Props>): ReactNode {
  return (
    <Group justify="space-between" gap="xs" wrap="nowrap">
      <Text size="xs" c="dimmed">
        {options.label}
      </Text>
      <Button
        size="compact-xs"
        variant="subtle"
        color="neutral"
        onClick={options.onChangeLocation}
      >
        {options.actionLabel}
      </Button>
    </Group>
  );
}
