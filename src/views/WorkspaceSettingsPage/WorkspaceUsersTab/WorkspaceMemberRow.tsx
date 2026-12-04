import { useLingui } from "@lingui/react/macro";
import { Badge, Group, Table, Text } from "@mantine/core";
import { WorkspaceMemberActionsCell } from "./WorkspaceMemberActionsCell";
import type { WorkspaceMemberProfile } from "$/models/User/UserProfile.types";
import type { ReactNode } from "react";

type Props = {
  user: WorkspaceMemberProfile;
  isAdmin: boolean;
  isEditDisabled: boolean;
  isOwner: boolean;
  workspaceSlug: string;
  privateResourceTotal: number;
  onEdit: (user: WorkspaceMemberProfile) => void;
  onConfirmRemove: (userId: WorkspaceMemberProfile["userId"]) => void;
};

/** Renders a workspace member row with role, tags, and admin actions. */
export function WorkspaceMemberRow(props: Props): ReactNode {
  const { t } = useLingui();
  const roleLabel = props.user.roleGroupName ?? t`Custom role`;

  return (
    <Table.Tr>
      <Table.Td>{props.user.displayName}</Table.Td>
      <Table.Td>
        <Group gap="xs">
          <Text size="sm">{roleLabel}</Text>
          {props.user.tags.map((tag) => {
            return (
              <Badge key={tag.id} size="sm" color={tag.color} variant="light">
                {tag.name}
              </Badge>
            );
          })}
        </Group>
      </Table.Td>
      {props.isAdmin ? (
        <WorkspaceMemberActionsCell
          user={props.user}
          isEditDisabled={props.isEditDisabled}
          isOwner={props.isOwner}
          workspaceSlug={props.workspaceSlug}
          privateResourceTotal={props.privateResourceTotal}
          onEdit={props.onEdit}
          onConfirmRemove={props.onConfirmRemove}
        />
      ) : null}
    </Table.Tr>
  );
}
