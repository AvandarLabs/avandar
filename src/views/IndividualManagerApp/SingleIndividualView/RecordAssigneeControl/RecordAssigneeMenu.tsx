import { useLingui } from "@lingui/react/macro";
import { Menu, Text, UnstyledButton } from "@mantine/core";
import { IconChevronDown } from "@tabler/icons-react";
import { AssigneeMenuDropdown } from "@/views/IndividualManagerApp/SingleIndividualView/RecordAssigneeControl/AssigneeMenuDropdown";
import css from "@/views/IndividualManagerApp/SingleIndividualView/RecordAssigneeControl/RecordAssigneeControl.module.css";
import type { User } from "$/models/User/User";
import type { UserProfile } from "$/models/User/UserProfile";
import type { ReactNode } from "react";

type Props = {
  /** Every member of the workspace, loaded. */
  members: readonly UserProfile.WithRole[];
  /** What the trigger shows for the current assignee. */
  label: string;
  assigneeId: string | undefined;
  /** Whether a change is being saved. The menu stays closed until then. */
  isSaving: boolean;
  onChange: (userId: User.Id | undefined) => void;
};

/**
 * The assignee picker for a user who may assign a record: the current
 * assignee's name, opening a menu of Unassigned and every member.
 */
export function RecordAssigneeMenu({
  members,
  label,
  assigneeId,
  isSaving,
  onChange,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();

  return (
    <Menu position="bottom-start" width={260} disabled={isSaving}>
      <Menu.Target>
        <UnstyledButton
          className={css.recordAssigneeControlTrigger}
          aria-label={t`Assigned to: ${label}`}
          aria-busy={isSaving}
        >
          <Text size="sm" className={css.recordAssigneeControlLabel}>
            {label}
          </Text>
          <IconChevronDown
            size={14}
            aria-hidden
            className={css.recordAssigneeControlChevron}
          />
        </UnstyledButton>
      </Menu.Target>
      <AssigneeMenuDropdown
        members={members}
        assigneeId={assigneeId}
        onChange={onChange}
      />
    </Menu>
  );
}
