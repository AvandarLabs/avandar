import { useLingui } from "@lingui/react/macro";
import { Group, Text } from "@mantine/core";
import { modals } from "@mantine/modals";
import { IconEdit, IconTrash } from "@tabler/icons-react";
import type { RoleGroupWithMatrix } from "@/clients/permissions/PermissionsClient";
import type { ReactNode } from "react";

type Props = {
  roleGroup: RoleGroupWithMatrix;
  onEdit: (group: RoleGroupWithMatrix) => void;
  onDelete: (roleGroupId: string) => void;
};

/** Renders a custom role group row with edit and delete controls. */
export function CustomRoleGroupRow({
  roleGroup,
  onEdit,
  onDelete,
}: Props): ReactNode {
  const { t } = useLingui();
  return (
    <Group justify="space-between">
      <Text>{roleGroup.name}</Text>
      <Group gap="xs">
        <IconEdit
          size={18}
          style={{ cursor: "pointer" }}
          aria-label={t`Edit role group`}
          onClick={() => {
            onEdit(roleGroup);
          }}
        />
        <IconTrash
          size={18}
          style={{ cursor: "pointer" }}
          aria-label={t`Delete role group`}
          onClick={() => {
            modals.openConfirmModal({
              title: t`Delete role group`,
              children: t`Members still assigned to this group must be moved first.`,
              labels: { confirm: t`Delete`, cancel: t`Cancel` },
              confirmProps: { color: "red" },
              onConfirm: () => {
                onDelete(roleGroup.id);
              },
            });
          }}
        />
      </Group>
    </Group>
  );
}
