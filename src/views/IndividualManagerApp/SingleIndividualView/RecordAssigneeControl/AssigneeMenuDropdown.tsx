import { Trans, useLingui } from "@lingui/react/macro";
import { Menu } from "@mantine/core";
import { AssigneeMenuItem } from "@/views/IndividualManagerApp/SingleIndividualView/RecordAssigneeControl/AssigneeMenuItem";
import type { User } from "$/models/User/User";
import type { UserProfile } from "$/models/User/UserProfile";
import type { ReactNode } from "react";

type Props = {
  members: readonly UserProfile.WithRole[];
  assigneeId: string | undefined;
  onChange: (userId: User.Id | undefined) => void;
};

/**
 * Dropdown menu listing Unassigned first, then every workspace member sorted
 * alphabetically, rendered inside `RecordAssigneeMenu`.
 */
export function AssigneeMenuDropdown({
  members,
  assigneeId,
  onChange,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const sortedMembers = [...members].sort((first, second) => {
    return first.displayName.localeCompare(second.displayName);
  });

  return (
    <Menu.Dropdown>
      <Menu.Label>
        <Trans>Assign to</Trans>
      </Menu.Label>
      <AssigneeMenuItem
        label={t`Unassigned`}
        isCurrent={assigneeId === undefined}
        onPick={() => {
          onChange(undefined);
        }}
      />
      {sortedMembers.map((member) => {
        return (
          <AssigneeMenuItem
            key={member.userId}
            label={member.displayName}
            isCurrent={member.userId === assigneeId}
            onPick={() => {
              onChange(member.userId);
            }}
          />
        );
      })}
    </Menu.Dropdown>
  );
}
