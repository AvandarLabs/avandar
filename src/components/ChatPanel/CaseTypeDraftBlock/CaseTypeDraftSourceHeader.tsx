import { useLingui } from "@lingui/react/macro";
import { ActionIcon, Group, Select, Tooltip } from "@mantine/core";
import { IconDatabase, IconTrash } from "@tabler/icons-react";
import css from "./CaseTypeDraftCard.module.css";

type Props = {
  datasetId: string;
  datasetName: string;
  datasetOptions: ReadonlyArray<{ value: string; label: string }>;
  onReplaceDataset: (datasetId: string, nextDatasetId: string) => void;
  onRemoveDataset: (datasetId: string) => void;
};

/** Dataset selector and remove button for one source section in a draft. */
export function CaseTypeDraftSourceHeader(
  props: Readonly<Props>,
): React.ReactNode {
  const { t } = useLingui();
  const { datasetId, datasetName, datasetOptions } = props;

  return (
    <Group gap="xs" wrap="nowrap">
      <IconDatabase size={14} color="var(--mantine-color-blue-6)" />
      <Select
        className={css.datasetSelect}
        size="xs"
        aria-label={t`Dataset ${datasetName}`}
        data={datasetOptions}
        value={datasetId}
        allowDeselect={false}
        searchable
        onChange={(value) => {
          if (value && value !== datasetId) {
            props.onReplaceDataset(datasetId, value);
          }
        }}
      />
      <Tooltip label={t`Remove this dataset`}>
        <ActionIcon
          size="sm"
          variant="subtle"
          color="red"
          aria-label={t`Remove ${datasetName}`}
          onClick={() => {
            props.onRemoveDataset(datasetId);
          }}
        >
          <IconTrash size={14} />
        </ActionIcon>
      </Tooltip>
    </Group>
  );
}
