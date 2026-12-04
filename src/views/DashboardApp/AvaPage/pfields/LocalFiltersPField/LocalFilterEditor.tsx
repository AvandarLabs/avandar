import { useLingui } from "@lingui/react/macro";
import { ActionIcon, Box, Group, Stack, TextInput } from "@mantine/core";
import { IconTrash } from "@tabler/icons-react";
import { LocalFilterColumnSelect } from "./LocalFilterColumnSelect";
import { LocalFilterModeAndValues } from "./LocalFilterModeAndValues";
import css from "./LocalFiltersPField.module.css";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type {
  LegacyLocalFilter,
  LocalFilter,
} from "@/views/DashboardApp/AvaPage/pblocks/DataVizPBlock/DataVizPBlock/DataVizFilters/DataVizFilters";
import type { ReactNode } from "react";

type Props = {
  /** The columns a filter can target: no list column. */
  columns: readonly QueryResult.ColumnWithId[];
  filter: LocalFilter | LegacyLocalFilter;
  onChange: (filter: LocalFilter | LegacyLocalFilter) => void;
  onRemove: () => void;
};

/** Edits one visualization-local filter definition. */
export function LocalFilterEditor({
  filter,
  columns,
  onChange,
  onRemove,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const updateFilter = (
    changes: Partial<LocalFilter | LegacyLocalFilter>,
  ): void => {
    onChange({ ...filter, ...changes });
  };

  return (
    <Box p="xs" className={css.localFilterEditorContainer}>
      <Stack gap={6}>
        <Group justify="space-between">
          <TextInput
            size="xs"
            placeholder={t`Label, e.g. Region`}
            value={filter.label}
            onChange={(event) => {
              updateFilter({ label: event.currentTarget.value });
            }}
            className={css.localFilterEditorLabel}
          />
          <ActionIcon
            variant="subtle"
            color="red"
            size="sm"
            onClick={onRemove}
            aria-label={t`Remove local filter`}
          >
            <IconTrash size={14} />
          </ActionIcon>
        </Group>
        <LocalFilterColumnSelect
          columns={columns}
          filter={filter}
          onUpdate={updateFilter}
        />
        <LocalFilterModeAndValues filter={filter} onUpdate={updateFilter} />
      </Stack>
    </Box>
  );
}
