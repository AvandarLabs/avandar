import { useLingui } from "@lingui/react/macro";
import { ActionIcon, Menu } from "@mantine/core";
import { IconDots } from "@tabler/icons-react";
import type { ReactNode } from "react";

type Props = { title: string; isCopying: boolean };

/** Provides the action trigger and shows work in progress while copying. */
export function DataPageRowMenuTrigger({
  title: savedTitle,
  isCopying,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const title = savedTitle || t`Untitled page`;
  return (
    <Menu.Target>
      <ActionIcon
        aria-label={t`More for ${title}`}
        color="neutral"
        size={28}
        variant="subtle"
        loading={isCopying}
      >
        <IconDots size={16} aria-hidden="true" />
      </ActionIcon>
    </Menu.Target>
  );
}
