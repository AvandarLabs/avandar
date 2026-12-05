import { Trans } from "@lingui/react/macro";
import { Table } from "@mantine/core";
import { WorkspaceMemberRow } from "./WorkspaceMemberRow";
import { WorkspacePendingInviteRow } from "./WorkspacePendingInviteRow";
import type { WorkspaceMemberProfile } from "$/models/User/UserProfile.types";
import type { ReactNode } from "react";

type PendingInviteItem = {
  id: string;
  email: string;
  role: string;
  roleGroupName?: string | null;
  inviteStatus: string;
};

type Props = {
  workspaceUsers: readonly WorkspaceMemberProfile[];
  pendingInvites: readonly PendingInviteItem[];
  ownerId: string;
  workspaceSlug: string;
  isAdmin: boolean;
  isEditMemberDisabled: boolean;
  privateResourceTotalByUserId: Readonly<Record<string, number>>;
  onEditMember: (member: WorkspaceMemberProfile) => void;
  onConfirmRemoveMember: (userId: WorkspaceMemberProfile["userId"]) => void;
};

/** Renders the members and pending invites table in workspace settings. */
export function WorkspaceUsersTable(props: Props): ReactNode {
  return (
    <Table>
      <Table.Thead>
        <Table.Tr>
          <Table.Th w="280px">
            <Trans>Name</Trans>
          </Table.Th>
          <Table.Th>
            <Trans>Role & user groups</Trans>
          </Table.Th>
          {props.isAdmin ? <Table.Th w="120px" /> : null}
        </Table.Tr>
      </Table.Thead>
      <Table.Tbody>
        {props.workspaceUsers.map((user) => {
          return (
            <WorkspaceMemberRow
              key={user.userId}
              user={user}
              isAdmin={props.isAdmin}
              isEditDisabled={props.isEditMemberDisabled}
              isOwner={props.ownerId === user.userId}
              workspaceSlug={props.workspaceSlug}
              privateResourceTotal={
                props.privateResourceTotalByUserId[user.userId] ?? 0
              }
              onEdit={props.onEditMember}
              onConfirmRemove={props.onConfirmRemoveMember}
            />
          );
        })}
        {props.pendingInvites.map((invite) => {
          return (
            <WorkspacePendingInviteRow
              key={invite.id}
              invite={invite}
              isAdmin={props.isAdmin}
            />
          );
        })}
      </Table.Tbody>
    </Table>
  );
}
