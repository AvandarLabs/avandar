import { Group, Text } from "@mantine/core";
import type { ReactNode } from "react";

type Props = {
  minLabel: string;
  maxLabel: string;
};

/** Renders the min and max endpoint labels beneath `NumberRangeBar`. */
export function NumberRangeLabels({
  minLabel,
  maxLabel,
}: Readonly<Props>): ReactNode {
  return (
    <Group
      justify="space-between"
      gap={0}
      pos="absolute"
      left={0}
      right={0}
      top={32}
    >
      <Text size="xs" c="dimmed" ff="monospace">
        {minLabel}
      </Text>
      <Text size="xs" c="dimmed" ff="monospace">
        {maxLabel}
      </Text>
    </Group>
  );
}
