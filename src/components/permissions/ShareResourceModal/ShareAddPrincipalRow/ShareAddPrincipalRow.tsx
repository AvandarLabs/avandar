import { Trans, useLingui } from "@lingui/react/macro";
import { Button, Group, Select } from "@mantine/core";
import { useMemo, useState } from "react";
import { useShareRoleOptions } from "../useShareRoleOptions";
import type { RoleLevel } from "$/models/Permissions/Permissions.types";

type Option = { value: string; label: string };

type Selection = {
  principalType: "user" | "user_group";
  principalId: string;
  role: RoleLevel;
};

type Props = {
  members: readonly Option[];
  groups: readonly Option[];
  isAdding: boolean;
  /**
   * Greys out the whole row. Set when the resource is private, where adding a
   * principal is not an available action.
   */
  isDisabled?: boolean;
  onAdd: (selection: Selection) => void;
};

function _buildGroupedPrincipalOptions({
  members,
  groups,
  labels,
}: Readonly<{
  members: readonly Option[];
  groups: readonly Option[];
  labels: Readonly<{ members: string; userGroups: string }>;
}>): Array<{ group: string; items: Option[] }> {
  const data: Array<{ group: string; items: Option[] }> = [];
  if (members.length > 0) {
    data.push({
      group: labels.members,
      items: members.map((member) => {
        return { value: `user:${member.value}`, label: member.label };
      }),
    });
  }
  if (groups.length > 0) {
    data.push({
      group: labels.userGroups,
      items: groups.map((group) => {
        return { value: `user_group:${group.value}`, label: group.label };
      }),
    });
  }
  return data;
}

type ShareAddPrincipalForm = {
  target: string | undefined;
  onTargetChange: (value: string | undefined) => void;
  role: RoleLevel;
  onRoleChange: (value: string | undefined) => void;
  roleOptions: Array<{ value: RoleLevel; label: string }>;
  groupedOptions: Array<{ group: string; items: Option[] }>;
  nothingFoundMessage: string;
  onShareClick: () => void;
};

function useShareAddPrincipalForm(props: Props): ShareAddPrincipalForm {
  const { members, groups, onAdd } = props;
  const { t } = useLingui();
  const [target, setTarget] = useState<string | undefined>(undefined);
  const [role, setRole] = useState<RoleLevel>("viewer");
  const roleOptions = useShareRoleOptions();
  const groupedOptions = useMemo(() => {
    return _buildGroupedPrincipalOptions({
      members,
      groups,
      labels: { members: t`Members`, userGroups: t`User groups` },
    });
  }, [members, groups, t]);
  const isEmptySource = members.length === 0 && groups.length === 0;
  return {
    target,
    onTargetChange: (nextTarget) => {
      setTarget(nextTarget);
    },
    role,
    onRoleChange: (value) => {
      if (value) {
        setRole(value as RoleLevel);
      }
    },
    roleOptions,
    groupedOptions,
    nothingFoundMessage: isEmptySource
      ? t`No members or user groups yet. Invite members or create user groups in Workspace settings.`
      : t`No matches`,
    onShareClick: () => {
      if (!target) {
        return;
      }
      const [principalType, principalId] = target.split(":") as [
        "user" | "user_group",
        string,
      ];
      onAdd({ principalType, principalId, role });
      setTarget(undefined);
    },
  };
}

/**
 * Top of the modal: a single searchable combobox over users + user_groups
 * with an inline role picker and a Share button. Emits a normalized
 * `Selection` when the user commits a row.
 */
export function ShareAddPrincipalRow(props: Props): JSX.Element {
  const { isAdding, isDisabled = false } = props;
  const { t } = useLingui();
  const form = useShareAddPrincipalForm(props);

  return (
    <Group align="flex-end" wrap="nowrap" gap="sm">
      <Select
        flex={1}
        disabled={isDisabled}
        placeholder={t`Search by name or user group`}
        description={t`Add a member or a user group to grant access. Use General access above to share more broadly.`}
        data={form.groupedOptions}
        value={form.target ?? null}
        onChange={(value) => {
          form.onTargetChange(value ?? undefined);
        }}
        searchable
        nothingFoundMessage={form.nothingFoundMessage}
        aria-label={t`Add people or user groups`}
      />
      <Select
        w={120}
        disabled={isDisabled}
        label={t`Role`}
        data={form.roleOptions}
        value={form.role}
        allowDeselect={false}
        onChange={(value) => {
          form.onRoleChange(value ?? undefined);
        }}
        aria-label={t`Role for new share`}
      />
      <Button
        loading={isAdding}
        disabled={isDisabled || !form.target}
        onClick={form.onShareClick}
      >
        <Trans>Share</Trans>
      </Button>
    </Group>
  );
}
