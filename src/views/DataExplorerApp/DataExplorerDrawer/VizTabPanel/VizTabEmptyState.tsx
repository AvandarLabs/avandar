import { Stack, Text } from "@mantine/core";
import css from "@/views/DataExplorerApp/DataExplorerDrawer/VizTabPanel/VizTabPanel.module.css";
import type { ReactNode } from "react";

type Props = {
  title: ReactNode;
  description: ReactNode;
};

/** Empty state notice shown inside the drawer's Visualizations tab. */
export function VizTabEmptyState({ title, description }: Props): ReactNode {
  return (
    <Stack gap={4} className={css.emptyState}>
      <Text size="sm" fw={600} c="neutral.7">
        {title}
      </Text>
      <Text size="xs" c="neutral.6">
        {description}
      </Text>
    </Stack>
  );
}
