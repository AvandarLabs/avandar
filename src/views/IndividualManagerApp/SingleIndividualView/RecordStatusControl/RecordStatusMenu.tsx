import { Tooltip } from "@avandar/ui";
import { useLingui } from "@lingui/react/macro";
import { Menu, UnstyledButton } from "@mantine/core";
import { IconChevronDown } from "@tabler/icons-react";
import { StatusBadge } from "@/components/caseStatuses/StatusBadge/StatusBadge";
import css from "@/views/IndividualManagerApp/SingleIndividualView/RecordStatusControl/RecordStatusControl.module.css";
import { RecordStatusMenuDropdown } from "@/views/IndividualManagerApp/SingleIndividualView/RecordStatusControl/RecordStatusMenuDropdown";
import type { ConceptStatus } from "$/models/ontology/ConceptStatus/ConceptStatus";
import type { ReactNode } from "react";

type Props = {
  /** The case type's statuses, in position order. */
  statuses: readonly ConceptStatus.T[];
  currentStatus: ConceptStatus.T;
  /** Whether a change is being saved. The menu stays closed until then. */
  isSaving: boolean;
  onChange: (statusId: ConceptStatus.Id) => void;
};

/**
 * The status picker for a user who may change a record's status: the
 * current status as a badge, opening a menu of every status.
 *
 * A menu rather than a `Select`: menu items take real focus, which is what
 * lets each status's description open on keyboard focus as well as on
 * hover. Combobox options are only highlighted, never focused.
 */
export function RecordStatusMenu({
  statuses,
  currentStatus,
  isSaving,
  onChange,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();

  return (
    <Menu position="bottom-start" width={260} disabled={isSaving}>
      <Tooltip
        label={currentStatus.description}
        disabled={!currentStatus.description}
        multiline
        maw={280}
      >
        <Menu.Target>
          <UnstyledButton
            className={css.recordStatusControlTrigger}
            aria-label={t`Status: ${currentStatus.name}`}
            aria-busy={isSaving}
          >
            <StatusBadge
              name={currentStatus.name}
              color={currentStatus.color}
              withTooltip={false}
            />
            <IconChevronDown
              size={14}
              aria-hidden
              className={css.recordStatusControlChevron}
            />
          </UnstyledButton>
        </Menu.Target>
      </Tooltip>
      <RecordStatusMenuDropdown
        statuses={statuses}
        currentStatusId={currentStatus.id}
        onChange={onChange}
      />
    </Menu>
  );
}
