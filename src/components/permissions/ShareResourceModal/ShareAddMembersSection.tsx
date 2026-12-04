import { Trans } from "@lingui/react/macro";
import { Stack, Text } from "@mantine/core";
import { ShareAddPrincipalRow } from "./ShareAddPrincipalRow/ShareAddPrincipalRow";
import type { AddPrincipalSelection } from "./useShareResourceModalState/makeShareRowCallbacks";
import type { ReactNode } from "react";

type Option = { value: string; label: string };

type Props = {
  members: readonly Option[];
  groups: readonly Option[];
  isAdding: boolean;
  isDisabled: boolean;
  onAdd: (selection: AddPrincipalSelection) => void;
};

/** Section for adding direct member or user-group shares. */
export function ShareAddMembersSection(props: Readonly<Props>): ReactNode {
  return (
    <Stack gap="xs">
      <Text fw={600} size="sm">
        <Trans>Give access to additional members</Trans>
      </Text>
      <ShareAddPrincipalRow
        members={props.members}
        groups={props.groups}
        isAdding={props.isAdding}
        isDisabled={props.isDisabled}
        onAdd={props.onAdd}
      />
    </Stack>
  );
}
