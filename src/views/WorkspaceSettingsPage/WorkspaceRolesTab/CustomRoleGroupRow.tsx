import { useLingui } from "@lingui/react/macro";
import { ActionIcon, Group, Text } from "@mantine/core";
import { modals } from "@mantine/modals";
import { IconEdit, IconTrash } from "@tabler/icons-react";
import type { RoleGroupWithMatrix } from "@/clients/permissions/PermissionsClient";
import type { ReactNode } from "react";

type Props = {
  roleGroup: RoleGroupWithMatrix;
  disabled: boolean;
  onEdit: (group: RoleGroupWithMatrix) => void;
  onDelete: (roleGroupId: string) => void;
};

function useDeleteRoleGroupConfirm(
  onDelete: (roleGroupId: string) => void,
): (roleGroupId: string) => void {
  const { t } = useLingui();
  return (roleGroupId: string): void => {
    modals.openConfirmModal({
      title: t`Delete role group`,
      children: t`Members still assigned to this group must be moved first.`,
      labels: { confirm: t`Delete`, cancel: t`Cancel` },
      confirmProps: { color: "red" },
      onConfirm: () => {
        onDelete(roleGroupId);
      },
    });
  };
}

/** Renders a custom role group row with edit and delete controls. */
export function CustomRoleGroupRow({
  roleGroup,
  disabled,
  onEdit,
  onDelete,
}: Props): ReactNode {
  const { t } = useLingui();
  const confirmDelete = useDeleteRoleGroupConfirm(onDelete);
  return (
    <Group justify="space-between">
      <Text>{roleGroup.name}</Text>
      <Group gap="xs">
        <ActionIcon
          variant="subtle"
          color="neutral"
          size="sm"
          disabled={disabled}
          aria-label={t`Edit role group`}
          onClick={() => {
            if (!disabled) {
              onEdit(roleGroup);
            }
          }}
        >
          <IconEdit size={18} />
        </ActionIcon>
        <ActionIcon
          variant="subtle"
          color="neutral"
          size="sm"
          disabled={disabled}
          aria-label={t`Delete role group`}
          onClick={() => {
            if (!disabled) {
              confirmDelete(roleGroup.id);
            }
          }}
        >
          <IconTrash size={18} />
        </ActionIcon>
      </Group>
    </Group>
  );
}
