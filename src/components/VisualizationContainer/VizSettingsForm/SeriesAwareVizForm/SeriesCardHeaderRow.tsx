import { useLingui } from "@lingui/react/macro";
import { ActionIcon, Box, Group } from "@mantine/core";
import { IconTrash } from "@tabler/icons-react";
import { Control } from "@/components/VisualizationContainer/VizSettingsForm/Control/Control";
import css from "@/components/VisualizationContainer/VizSettingsForm/SeriesAwareVizForm/SeriesAwareVizForm.module.css";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { ReactNode } from "react";

const _NUMERIC_COLUMN_PICKER_SPEC = {
  kind: "columnPicker",
  dataType: "numeric",
} as const;

type Props = {
  columnKey: QueryColumn.Id;
  numericFields: readonly QueryResult.ColumnWithId[];
  onKeyChange: (nextKey: string | null) => void;
  onRemove: () => void;
};

/** Column picker and remove button header row inside a `SeriesCard`. */
export function SeriesCardHeaderRow({
  columnKey,
  numericFields,
  onKeyChange,
  onRemove,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();

  return (
    <Group justify="space-between" wrap="nowrap">
      <Box className={css.flexFillMinW0}>
        <Control
          label={t`Column`}
          spec={_NUMERIC_COLUMN_PICKER_SPEC}
          value={columnKey}
          onChange={(nextValue) => {
            onKeyChange(typeof nextValue === "string" ? nextValue : null);
          }}
          fields={numericFields}
        />
      </Box>
      <ActionIcon
        aria-label={t`Remove series`}
        variant="subtle"
        color="red"
        onClick={onRemove}
        mt="lg"
      >
        <IconTrash size={16} />
      </ActionIcon>
    </Group>
  );
}
