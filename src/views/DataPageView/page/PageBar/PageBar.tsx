import { Group } from "@mantine/core";
import { PageBarItems } from "@/views/DataPageView/page/PageBar/PageBarItems";
import type { ReactNode } from "react";

/** The controls for the whole page, in the slate's toolbar. */
export function PageBar(): ReactNode {
  return (
    <Group gap="xs" justify="flex-end" wrap="nowrap">
      {PageBarItems.map(({ id, Component }) => {
        return <Component key={id} />;
      })}
    </Group>
  );
}
