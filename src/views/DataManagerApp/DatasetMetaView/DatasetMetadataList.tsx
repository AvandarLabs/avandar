import { Model } from "@avandar/models";
import { FloatingLoader, ObjectDescriptionList } from "@avandar/ui";
import { assertIsDefined, where } from "@avandar/utils";
import { useLingui } from "@lingui/react/macro";
import { avaDataTypeLabel } from "$/copy/avaDataTypeLabel";
import { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { DatasetQueryClient } from "@/clients/datasets/DatasetQueryClient";
import { LocalDatasetClient } from "@/clients/datasets/LocalDatasetClient/LocalDatasetClient";
import { notifySuccess } from "@/utils/notifications/notify";
import { BoundColumnName } from "@/views/DataManagerApp/DatasetMetaView/DatasetColumnCodes/BoundColumnName";
import { ConvertedTypeNote } from "@/views/DataManagerApp/DatasetMetaView/DatasetColumnCodes/ConvertedTypeNote";
import { EntryDescription } from "@/views/DataManagerApp/DatasetMetaView/DatasetColumnCodes/EntryDescription";
import type { ColumnCodes } from "$/models/dataDictionaries/ColumnCodes/ColumnCodes";
import type { CsvFileDataset } from "$/models/datasets/CsvFileDataset/CsvFileDataset";
import type { DatasetWithColumns } from "$/models/datasets/Dataset/Dataset.types";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { GoogleSheetsDataset } from "$/models/datasets/GoogleSheetsDataset/GoogleSheetsDataset";
import type { OpenDataDataset } from "$/models/datasets/OpenDataDataset/OpenDataDataset";
import type { PdfFileDataset } from "$/models/datasets/PdfFileDataset/PdfFileDataset";
import type { PostgresTableDataset } from "$/models/datasets/PostgresTableDataset/PostgresTableDataset";
import type { VirtualDataset } from "$/models/datasets/VirtualDataset/VirtualDataset";
import type { XlsxFileDataset } from "$/models/datasets/XlsxFileDataset/XlsxFileDataset";
import type { ComponentProps } from "react";
import type { SetOptional } from "type-fest";

/**
 * Caps the table at roughly a dozen rows before it starts scrolling, so a
 * six-column dataset takes six rows of height rather than a fixed box.
 */
const COLUMN_TABLE_MAX_HEIGHT = 420;

type DatasetWithColumnsAndSource = SetOptional<
  DatasetWithColumns,
  "columns"
> & {
  source:
    | CsvFileDataset.T
    | GoogleSheetsDataset.T
    | OpenDataDataset.T
    | PdfFileDataset.T
    | PostgresTableDataset.T
    | VirtualDataset.T
    | XlsxFileDataset.T
    | undefined;
};

type Props = {
  dataset: DatasetWithColumnsAndSource;
  /** What attached dictionaries say about each column, by column name. */
  columnCodesByName: ReadonlyMap<string, ColumnCodes.T>;
};

type ColumnUpdatePayload = {
  id: DatasetColumn.Id;
  data: {
    description: string | undefined;
    dataType: AvaDataType.T | undefined;
    name: string | undefined;
  };
};

type ColumnKeyRenderOptions = NonNullable<
  ComponentProps<
    typeof ObjectDescriptionList<DatasetColumn.T[]>
  >["itemRenderOptions"]
>["keyRenderOptions"];

/** Sends a submitted cell value as a column update when it is a valid edit. */
function _submitColumnValue({
  value,
  columns,
  updateDatasetColumn,
}: {
  value: unknown;
  columns: readonly DatasetColumn.T[] | undefined;
  updateDatasetColumn: ReturnType<typeof useUpdateDatasetColumn>[0];
}): void {
  const payload = _buildColumnUpdatePayload({ value, columns });
  if (payload) {
    updateDatasetColumn(payload);
  }
}

function _buildColumnUpdatePayload({
  value,
  columns,
}: {
  value: unknown;
  columns: readonly DatasetColumn.T[] | undefined;
}): ColumnUpdatePayload | undefined {
  if (!Model.isOfModelType(value, "DatasetColumn")) {
    return undefined;
  }
  const datasetColumn = value as DatasetColumn.T;
  const prevDatasetColumn = columns?.find((column) => {
    return column.id === datasetColumn.id;
  });
  assertIsDefined(prevDatasetColumn);

  const newColumnName =
    datasetColumn.name !== prevDatasetColumn.name
      ? datasetColumn.name
      : undefined;
  const newDataType =
    (datasetColumn.dataType as string) !== datasetColumn.detectedDataType
      ? datasetColumn.dataType
      : undefined;
  const newDescription =
    datasetColumn.description !== prevDatasetColumn.description
      ? datasetColumn.description
      : undefined;

  if (
    newDescription === undefined &&
    newDataType === undefined &&
    newColumnName === undefined
  ) {
    return undefined;
  }
  return {
    id: datasetColumn.id,
    data: {
      description: newDescription,
      dataType: newDataType,
      name: newColumnName,
    },
  };
}

function _buildDataTypeRenderOptions(
  columnCodesByName: ReadonlyMap<string, ColumnCodes.T>,
): NonNullable<ColumnKeyRenderOptions>["dataType"] {
  return {
    renderAsType: {
      type: "text",
      choices: AvaDataType.Types.map((type) => {
        return { value: type, label: avaDataTypeLabel(type) };
      }),
    },
    renderValue: (dataType, _rootData, column) => {
      const codes = columnCodesByName.get(column.name);
      return codes?.mode === "convert" ? (
        <ConvertedTypeNote dataType={dataType} codes={codes} />
      ) : (
        avaDataTypeLabel(dataType)
      );
    },
    renderEditableValue: (dataType, _rootData, column) => {
      const codes = columnCodesByName.get(column.name);
      return codes?.mode === "convert" ? (
        <ConvertedTypeNote dataType={dataType} codes={codes} />
      ) : undefined;
    },
  };
}

function _buildKeyRenderOptions(options: {
  datasetId: DatasetWithColumnsAndSource["id"];
  columnCodesByName: ReadonlyMap<string, ColumnCodes.T>;
}): ColumnKeyRenderOptions {
  const { datasetId, columnCodesByName } = options;
  return {
    name: {
      renderValue: (name) => {
        const columnName = String(name);
        const codes = columnCodesByName.get(columnName);
        return codes ? (
          <BoundColumnName
            name={columnName}
            codes={codes}
            datasetId={datasetId}
          />
        ) : undefined;
      },
    },
    description: {
      renderAsType: "text",
      renderValue: (description, _rootData, column) => {
        const codes = columnCodesByName.get(column.name);
        return !description && codes?.description ? (
          <EntryDescription codes={codes} />
        ) : undefined;
      },
    },
    dataType: _buildDataTypeRenderOptions(columnCodesByName),
  };
}

function useUpdateDatasetColumn(
  datasetId: DatasetWithColumnsAndSource["id"],
): ReturnType<typeof DatasetColumnClient.useUpdate> {
  const { t } = useLingui();
  const [dropLocalDataset] = LocalDatasetClient.useDropLocalDataset({
    queryToInvalidate: LocalDatasetClient.QueryKeys.getAll(),
  });
  return DatasetColumnClient.useUpdate({
    queriesToInvalidate: [
      DatasetColumnClient.QueryKeys.getAll(
        where("dataset_id", "eq", datasetId),
      ),
      // The Locations section reads the dataset's columns under this one.
      DatasetColumnClient.QueryKeys.getAll(
        where("dataset_id", "in", [datasetId]),
      ),
      [DatasetQueryClient.getClientName()],
    ],
    onSuccess: () => {
      notifySuccess(t`Column description updated successfully!`);
      dropLocalDataset({ datasetId });
    },
  });
}

function useColumnTableHeaders(): Partial<
  Record<keyof DatasetColumn.T, string>
> {
  const { t } = useLingui();
  return { name: t`Name`, dataType: t`Type`, description: t`Description` };
}

/**
 * The dataset's columns, with their detected types and descriptions, each
 * row editable in place.
 *
 * The parse settings live in the view's rail and the identity facts in its
 * header, which leaves this the one thing in the metadata tab a user actually
 * edits. Do not fold it back into a description list over the whole dataset
 * record: that gives a column's name the same visual weight as the CSV escape
 * character.
 */
export function DatasetMetadataList({
  dataset,
  columnCodesByName,
}: Props): JSX.Element {
  const { t } = useLingui();
  const headers = useColumnTableHeaders();
  const columnRows = (dataset.columns ?? []).map((column) => {
    return { ...column, description: column.description };
  });
  const [updateDatasetColumn, isUpdatingDatasetColumn] = useUpdateDatasetColumn(
    dataset.id,
  );

  return (
    <>
      <ObjectDescriptionList
        data={columnRows}
        renderAsTable
        editable
        maxHeight={COLUMN_TABLE_MAX_HEIGHT}
        renderTableHeader={(key: keyof DatasetColumn.T) => {
          return headers[key];
        }}
        itemRenderOptions={{
          includeKeys: ["name", "dataType", "description"],
          keyRenderOptions: _buildKeyRenderOptions({
            datasetId: dataset.id,
            columnCodesByName,
          }),
        }}
        onSubmitChange={async (value) => {
          _submitColumnValue({
            value,
            columns: dataset.columns,
            updateDatasetColumn,
          });
        }}
      />
      <FloatingLoader
        visible={isUpdatingDatasetColumn}
        label={t`Updating dataset`}
      />
    </>
  );
}
