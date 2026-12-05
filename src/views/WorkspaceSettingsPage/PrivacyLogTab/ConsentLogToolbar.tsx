import { Trans, useLingui } from "@lingui/react/macro";
import { Button, Group, Select } from "@mantine/core";
import { IconDownload, IconTrash } from "@tabler/icons-react";
import type { ConsentAuditEntry } from "@/models/privacy/ConsentAuditEntry/ConsentAuditEntry";
import type { ReactNode } from "react";

/** Filter selector value for consent decisions, including "all". */
export type ConsentFilterValue = "all" | ConsentAuditEntry.T["decision"];

type Props = {
  filter: ConsentFilterValue;
  onFilterChange: (value: ConsentFilterValue) => void;
  hasEntries: boolean;
  onDownloadCsv: () => void;
  onConfirmClear: () => void;
};

function useDecisionFilterOptions(): Array<{
  value: ConsentFilterValue;
  label: string;
}> {
  const { t } = useLingui();
  return [
    { value: "all", label: t`All decisions` },
    { value: "approved", label: t`Approved` },
    { value: "used_suggestion", label: t`Used suggestion` },
    { value: "cancelled", label: t`Cancelled` },
    { value: "edited", label: t`Edited` },
  ];
}

/** Decision filter, CSV export, and Clear Log actions for ConsentLogPanel. */
export function ConsentLogToolbar(props: Props): ReactNode {
  const { t } = useLingui();
  const options = useDecisionFilterOptions();
  return (
    <Group justify="space-between">
      <Select
        label={t`Decision`}
        data={options}
        value={props.filter}
        onChange={(value) => {
          props.onFilterChange((value as ConsentFilterValue) ?? "all");
        }}
        w={260}
      />
      <Group gap="xs">
        <Button
          variant="outline"
          color="neutral"
          leftSection={<IconDownload size={16} />}
          disabled={!props.hasEntries}
          onClick={props.onDownloadCsv}
          size="sm"
        >
          <Trans>Export CSV</Trans>
        </Button>
        <Button
          variant="outline"
          color="red"
          leftSection={<IconTrash size={16} />}
          disabled={!props.hasEntries}
          onClick={props.onConfirmClear}
          size="sm"
        >
          <Trans>Clear log</Trans>
        </Button>
      </Group>
    </Group>
  );
}
