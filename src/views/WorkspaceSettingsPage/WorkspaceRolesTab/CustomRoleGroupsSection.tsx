import { Trans } from "@lingui/react/macro";
import { Button, Group, Text, Title } from "@mantine/core";
import { CustomRoleGroupRow } from "./CustomRoleGroupRow";
import type { RoleGroupWithMatrix } from "@/clients/permissions/PermissionsClient";
import type { ReactNode } from "react";

type Props = {
  customs: readonly RoleGroupWithMatrix[];
  disabled: boolean;
  onCreate: () => void;
  onEdit: (group: RoleGroupWithMatrix) => void;
  onDelete: (roleGroupId: string) => void;
};

/** Renders the custom role groups header, create button, and row list. */
export function CustomRoleGroupsSection({
  customs,
  disabled,
  onCreate,
  onEdit,
  onDelete,
}: Props): ReactNode {
  return (
    <>
      <Group justify="space-between">
        <Title order={4}>
          <Trans>Custom role groups</Trans>
        </Title>
        <Button size="xs" disabled={disabled} onClick={onCreate}>
          <Trans>New role group</Trans>
        </Button>
      </Group>
      {customs.length === 0 ? (
        <Text size="sm" c="dimmed">
          <Trans>No custom groups yet.</Trans>
        </Text>
      ) : null}
      {customs.map((roleGroup) => {
        return (
          <CustomRoleGroupRow
            key={roleGroup.id}
            roleGroup={roleGroup}
            disabled={disabled}
            onEdit={onEdit}
            onDelete={onDelete}
          />
        );
      })}
    </>
  );
}
