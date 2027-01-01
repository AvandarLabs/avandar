import { MAX_ADDRESS_COLUMNS } from "$/utils/geocoding/geocoding.constants";
import { Select } from "@avandar/ui";
import { useLingui } from "@lingui/react/macro";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";

type Props = Readonly<{
  /** Lets the list move focus here once its last column is removed. */
  id: string;
  choices: readonly DatasetColumn.T[];
  selectedColumnIds: readonly DatasetColumn.Id[];
  onAdd: (columnId: DatasetColumn.Id) => void;
}>;

/** Adds one more address column, up to six, from those not chosen yet. */
export function AddColumnSelect(props: Props): JSX.Element {
  const { choices, id, onAdd, selectedColumnIds } = props;
  const { t } = useLingui();
  const addOptions = choices
    .filter((column) => {
      return !selectedColumnIds.includes(column.id);
    })
    .map((column) => {
      return { value: column.id, label: column.name };
    });
  const isFull = selectedColumnIds.length >= MAX_ADDRESS_COLUMNS;
  return (
    <Select<DatasetColumn.Id>
      id={id}
      label={t`Add a column`}
      placeholder={isFull ? t`Up to six columns` : t`Choose a column`}
      data={addOptions}
      value={null}
      searchable
      disabled={isFull || addOptions.length === 0}
      onChange={(columnId) => {
        if (columnId !== null) {
          onAdd(columnId);
        }
      }}
    />
  );
}
