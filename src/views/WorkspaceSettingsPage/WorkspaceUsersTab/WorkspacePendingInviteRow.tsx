import { capitalize } from "@avandar/utils";
import { Table, Text } from "@mantine/core";
import type { ReactNode } from "react";

type PendingInviteRowItem = {
  id: string;
  email: string;
  role: string;
  roleGroupName?: string | null;
  inviteStatus: string;
};

type Props = {
  invite: PendingInviteRowItem;
  isAdmin: boolean;
};

/** Renders a pending workspace invite row inside the members table. */
export function WorkspacePendingInviteRow({
  invite,
  isAdmin,
}: Props): ReactNode {
  const roleLabel = invite.roleGroupName ?? capitalize(invite.role);
  return (
    <Table.Tr>
      <Table.Td>{invite.email}</Table.Td>
      <Table.Td>
        <Text size="sm">{roleLabel}</Text>
      </Table.Td>
      {isAdmin ? (
        <Table.Td>
          <Text size="sm" c="dimmed">
            {invite.inviteStatus}
          </Text>
        </Table.Td>
      ) : null}
    </Table.Tr>
  );
}
