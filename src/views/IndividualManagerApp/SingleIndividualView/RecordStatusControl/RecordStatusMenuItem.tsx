import { Tooltip } from "@avandar/ui";
import { Menu } from "@mantine/core";
import { IconCheck } from "@tabler/icons-react";
import { StatusBadge } from "@/components/caseStatuses/StatusBadge/StatusBadge";
import type { ConceptStatus } from "$/models/ontology/ConceptStatus/ConceptStatus";
import type { ReactNode } from "react";

type Props = {
  status: ConceptStatus.T;
  isCurrent: boolean;
  onSelect: (statusId: ConceptStatus.Id) => void;
};

/** One status option row with description tooltip inside `RecordStatusMenu`. */
export function RecordStatusMenuItem({
  status,
  isCurrent,
  onSelect,
}: Readonly<Props>): ReactNode {
  return (
    <Tooltip
      label={status.description}
      disabled={!status.description}
      position="right"
      multiline
      maw={280}
    >
      <Menu.Item
        aria-current={isCurrent}
        rightSection={isCurrent ? <IconCheck size={14} aria-hidden /> : null}
        onClick={() => {
          onSelect(status.id);
        }}
      >
        <StatusBadge
          name={status.name}
          color={status.color}
          withTooltip={false}
        />
      </Menu.Item>
    </Tooltip>
  );
}
