import { Group, Loader, Text } from "@mantine/core";
import type { ReactNode } from "react";

type Props = {
  children: ReactNode;
};

/**
 * Live-region loading indicator paired with status copy. Rendered by
 * `SavedConnectionPanel` while listing tables or loading a relation preview.
 */
export function LoadingStatusMessage({
  children,
}: Readonly<Props>): JSX.Element {
  return (
    <Group gap="xs" role="status">
      <Loader size="xs" aria-hidden />
      <Text size="xs" c="dimmed">
        {children}
      </Text>
    </Group>
  );
}
