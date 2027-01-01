import { useLingui } from "@lingui/react/macro";
import { Button, Group } from "@mantine/core";
import type { InsertItem } from "@/views/DataPageView/editor/InsertItems/InsertItem.types";
import type { ReactNode } from "react";

type Props = {
  /** What the buttons do, for assistive technology. */
  label: string;
  items: readonly InsertItem[];
  onAdd: (item: InsertItem) => void;
};

/** A row of quiet buttons that each add something. */
export function AddBlockButtons({ label, items, onAdd }: Props): ReactNode {
  const { i18n } = useLingui();
  return (
    <Group gap={2} role="toolbar" aria-label={label}>
      {items.map((item) => {
        const { id, label: name, icon: Icon } = item;
        return (
          <Button
            key={id}
            size="compact-sm"
            variant="subtle"
            color="neutral"
            leftSection={<Icon size={15} aria-hidden />}
            onClick={() => {
              onAdd(item);
            }}
          >
            {i18n._(name)}
          </Button>
        );
      })}
    </Group>
  );
}
