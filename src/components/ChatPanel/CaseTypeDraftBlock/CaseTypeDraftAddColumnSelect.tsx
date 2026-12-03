import { useLingui } from "@lingui/react/macro";
import { Select } from "@mantine/core";

type CatalogColumn = {
  id: string;
  name: string;
};

type Props = {
  datasetId: string;
  datasetName: string;
  unusedColumns: readonly CatalogColumn[];
  onAddColumn: (
    column: Readonly<{ datasetId: string; columnId: string; name: string }>,
  ) => void;
};

/** Picker for mapping another unused column from a contributing dataset. */
export function CaseTypeDraftAddColumnSelect(
  props: Readonly<Props>,
): React.ReactNode {
  const { t } = useLingui();
  const { datasetId, datasetName, unusedColumns } = props;
  if (unusedColumns.length === 0) {
    return null;
  }

  return (
    <Select
      size="xs"
      aria-label={t`Add a field from ${datasetName}`}
      placeholder={t`Add a field`}
      data={unusedColumns.map((column) => {
        return { value: column.id, label: column.name };
      })}
      value={null}
      searchable
      onChange={(columnId) => {
        const column = unusedColumns.find((candidate) => {
          return candidate.id === columnId;
        });
        if (column) {
          props.onAddColumn({
            datasetId,
            columnId: column.id,
            name: column.name,
          });
        }
      }}
    />
  );
}
