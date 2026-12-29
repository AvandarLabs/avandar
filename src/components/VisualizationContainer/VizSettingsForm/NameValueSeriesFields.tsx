import { makeSelectOptions, Select } from "@avandar/ui";
import { propPasses } from "@avandar/utils";
import { useLingui } from "@lingui/react/macro";
import { Stack } from "@mantine/core";
import { useMemo } from "react";
import { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { ReactNode } from "react";

type Props = {
  fields: readonly QueryResult.ColumnWithId[];
  nameKey: QueryColumn.Id | undefined;
  valueKey: QueryColumn.Id | undefined;
  onPatch: (patch: {
    nameKey?: QueryColumn.Id;
    valueKey?: QueryColumn.Id;
  }) => void;
};

function _findFieldId({
  fields,
  selectedId,
}: {
  fields: readonly QueryResult.ColumnWithId[];
  selectedId: string | null;
}): QueryColumn.Id | undefined {
  return fields.find((column) => {
    return column.id === selectedId;
  })?.id;
}

function _buildFieldOptionLists(fields: readonly QueryResult.ColumnWithId[]) {
  return {
    fieldOptions: makeSelectOptions(fields, {
      valueKey: "id",
      labelKey: "name",
    }),
    numericFieldOptions: makeSelectOptions(
      fields.filter(propPasses("dataType", AvaDataType.isNumeric)),
      { valueKey: "id", labelKey: "name" },
    ),
  };
}

/** Shared name-column and value-column selectors for pie and funnel forms. */
export function NameValueSeriesFields(props: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const { fieldOptions, numericFieldOptions } = useMemo(() => {
    return _buildFieldOptionLists(props.fields);
  }, [props.fields]);

  return (
    <Stack gap="sm">
      <Select
        allowDeselect
        data={fieldOptions}
        label={t`Name column`}
        value={props.nameKey}
        disabled={fieldOptions.length === 0}
        placeholder={
          fieldOptions.length === 0
            ? t`No columns are available`
            : t`Select a column`
        }
        onChange={(field) => {
          props.onPatch({
            nameKey: _findFieldId({ fields: props.fields, selectedId: field }),
          });
        }}
      />
      <Select
        allowDeselect
        data={numericFieldOptions}
        label={t`Value column`}
        value={props.valueKey}
        disabled={numericFieldOptions.length === 0}
        placeholder={
          numericFieldOptions.length === 0
            ? t`There are no numeric columns`
            : t`Select a column`
        }
        onChange={(field) => {
          props.onPatch({
            valueKey: _findFieldId({ fields: props.fields, selectedId: field }),
          });
        }}
      />
    </Stack>
  );
}
