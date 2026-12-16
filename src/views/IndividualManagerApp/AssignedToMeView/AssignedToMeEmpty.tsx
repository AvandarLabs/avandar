import { Trans } from "@lingui/react/macro";
import { Stack, Text } from "@mantine/core";
import { IconInbox } from "@tabler/icons-react";
import css from "@/views/IndividualManagerApp/AssignedToMeView/AssignedToMeView.module.css";
import type { ReactNode } from "react";

/** A quiet block, since the view already sits inside the slate. */
export function AssignedToMeEmpty(): ReactNode {
  return (
    <Stack gap="xs" align="center" py="xxl" ta="center">
      <IconInbox
        size={22}
        stroke={1.5}
        aria-hidden
        className={css.assignedToMeEmptyIcon}
      />
      <Text size="sm" c="dimmed">
        <Trans>Nothing is assigned to you.</Trans>
      </Text>
    </Stack>
  );
}
