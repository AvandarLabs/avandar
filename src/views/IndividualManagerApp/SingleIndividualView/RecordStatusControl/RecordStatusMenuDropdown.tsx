import { Trans } from "@lingui/react/macro";
import { Menu } from "@mantine/core";
import { RecordStatusMenuItem } from "@/views/IndividualManagerApp/SingleIndividualView/RecordStatusControl/RecordStatusMenuItem";
import type { ConceptStatus } from "$/models/ontology/ConceptStatus/ConceptStatus";
import type { ReactNode } from "react";

type Props = {
  statuses: readonly ConceptStatus.T[];
  currentStatusId: ConceptStatus.Id;
  onChange: (statusId: ConceptStatus.Id) => void;
};

/** Dropdown menu listing every case status inside `RecordStatusMenu`. */
export function RecordStatusMenuDropdown({
  statuses,
  currentStatusId,
  onChange,
}: Readonly<Props>): ReactNode {
  return (
    <Menu.Dropdown>
      <Menu.Label>
        <Trans>Change status</Trans>
      </Menu.Label>
      {statuses.map((status) => {
        return (
          <RecordStatusMenuItem
            key={status.id}
            status={status}
            isCurrent={status.id === currentStatusId}
            onSelect={onChange}
          />
        );
      })}
    </Menu.Dropdown>
  );
}
