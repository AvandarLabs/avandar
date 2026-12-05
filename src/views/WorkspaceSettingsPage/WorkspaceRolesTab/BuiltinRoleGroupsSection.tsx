import { Trans } from "@lingui/react/macro";
import { Group, Text, Title } from "@mantine/core";
import { BUILTIN_ROLE_GROUP_NAMES } from "$/models/Permissions/PermissionsModule/RolesMatrixModule/preset-role-matrices";
import type { RoleGroupWithMatrix } from "@/clients/permissions/PermissionsClient";
import type { ReactNode } from "react";

type Props = {
  builtins: readonly RoleGroupWithMatrix[];
};

/** Renders the fixed built-in role presets list for a workspace. */
export function BuiltinRoleGroupsSection({ builtins }: Props): ReactNode {
  return (
    <>
      <Title order={4}>
        <Trans>Built-in presets</Trans>
      </Title>
      <Text size="sm" c="dimmed">
        <Trans>
          {BUILTIN_ROLE_GROUP_NAMES.globalAdmin},{" "}
          {BUILTIN_ROLE_GROUP_NAMES.globalEditor}, and{" "}
          {BUILTIN_ROLE_GROUP_NAMES.globalViewer} are fixed for every workspace.
        </Trans>
      </Text>
      {builtins.map((roleGroup) => {
        return (
          <Group key={roleGroup.id} justify="space-between">
            <Text fw={500}>{roleGroup.name}</Text>
            <Text size="sm" c="dimmed">
              <Trans>Preset</Trans>
            </Text>
          </Group>
        );
      })}
    </>
  );
}
