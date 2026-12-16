import { useLingui } from "@lingui/react/macro";
import { Select } from "@mantine/core";
import type { CaseTypeDraftSourceGroup } from "./useCaseTypeDraftEditor/useCaseTypeDraftEditor";

type CatalogColumn = {
  id: string;
  name: string;
};

type Props = {
  group: CaseTypeDraftSourceGroup;
  columns: readonly CatalogColumn[];
  columnNamesById: Readonly<Record<string, string>>;
  onSelectPrimaryKey: (
    datasetId: string,
    columnId: string,
    columnName: string,
  ) => void;
};

/**
 * Join-key choices for one dataset: its catalog columns, plus any drafted
 * column the catalog does not list, so a key the model named still shows.
 */
function _joinKeyOptions({
  columns,
  attributes,
  columnNamesById,
}: {
  columns: readonly CatalogColumn[];
  attributes: CaseTypeDraftSourceGroup["attributes"];
  columnNamesById: Readonly<Record<string, string>>;
}): Array<{ value: string; label: string }> {
  const catalogColumnIds = new Set(
    columns.map((column) => {
      return column.id;
    }),
  );
  const uncatalogued = attributes.flatMap((attribute) => {
    if (catalogColumnIds.has(attribute.columnId)) {
      return [];
    }
    return [
      {
        value: attribute.columnId,
        label: columnNamesById[attribute.columnId] ?? attribute.name,
      },
    ];
  });
  return [
    ...columns.map((column) => {
      return { value: column.id, label: column.name };
    }),
    ...uncatalogued,
  ];
}

/** Join-key column selector for one dataset contributing to a case type. */
export function CaseTypeDraftJoinKeySelect(
  props: Readonly<Props>,
): React.ReactNode {
  const { t } = useLingui();
  const { group, columns, columnNamesById } = props;
  const joinKeyOptions = _joinKeyOptions({
    columns,
    attributes: group.attributes,
    columnNamesById,
  });

  return (
    <Select
      size="xs"
      label={t`Join key`}
      description={t`The column matching this dataset's rows to a case`}
      data={joinKeyOptions}
      value={group.primaryKeyColumnId || null}
      placeholder={t`Choose a column`}
      allowDeselect={false}
      searchable
      onChange={(value) => {
        const column = columns.find((candidate) => {
          return candidate.id === value;
        });
        if (column) {
          props.onSelectPrimaryKey(group.datasetId, column.id, column.name);
        }
      }}
    />
  );
}
