import { useLingui } from "@lingui/react/macro";
import { Group, Text } from "@mantine/core";
import { modals } from "@mantine/modals";
import { IconEdit, IconTrash } from "@tabler/icons-react";
import css from "./WorkspaceUserGroupRow.module.css";
import type { UserGroupRow } from "@/clients/permissions/PermissionsClient";
import type { ReactNode } from "react";

type Props = {
  userGroupRow: UserGroupRow;
  onEdit: (row: UserGroupRow) => void;
  onDelete: (userGroupId: UserGroupRow["id"]) => void;
};

function useDeleteUserGroupConfirm(
  onDelete: (userGroupId: UserGroupRow["id"]) => void,
): (userGroupId: UserGroupRow["id"]) => void {
  const { t } = useLingui();
  return (userGroupId: UserGroupRow["id"]) => {
    modals.openConfirmModal({
      title: t`Delete user group`,
      children: t`This removes the user group from members and resources that use it.`,
      labels: { confirm: t`Delete`, cancel: t`Cancel` },
      confirmProps: { color: "red" },
      onConfirm: () => {
        onDelete(userGroupId);
      },
    });
  };
}

/** Single user-group row with color swatch, edit button, and delete action. */
export function WorkspaceUserGroupRow({
  userGroupRow,
  onEdit,
  onDelete,
}: Props): ReactNode {
  const { t } = useLingui();
  const confirmDelete = useDeleteUserGroupConfirm(onDelete);
  return (
    <Group justify="space-between">
      <Group gap="xs">
        <div
          style={{
            width: 14,
            height: 14,
            borderRadius: 4,
            backgroundColor: userGroupRow.color,
          }}
        />
        <Text>{userGroupRow.name}</Text>
      </Group>
      <Group gap="xs">
        <IconEdit
          size={18}
          className={css.workspaceUserGroupRowAction}
          aria-label={t`Edit user group`}
          onClick={() => {
            onEdit(userGroupRow);
          }}
        />
        <IconTrash
          size={18}
          className={css.workspaceUserGroupRowAction}
          aria-label={t`Delete user group`}
          onClick={() => {
            confirmDelete(userGroupRow.id);
          }}
        />
      </Group>
    </Group>
  );
}
