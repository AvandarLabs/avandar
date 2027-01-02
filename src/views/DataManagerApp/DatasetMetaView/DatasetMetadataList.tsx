import { Model } from "@avandar/models";
import { FloatingLoader, ObjectDescriptionList } from "@avandar/ui";
import { excludeUndefinedShallow, where } from "@avandar/utils";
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
  /** The column as it was when its edit began. */
  from: DatasetColumn.T;
  data: Partial<Pick<DatasetColumn.T, "description" | "dataType" | "name">>;
};

type ColumnKeyRenderOptions = NonNullable<
  ComponentProps<
    typeof ObjectDescriptionList<DatasetColumn.T[]>
  >["itemRenderOptions"]
>["keyRenderOptions"];

/** Sends a submitted cell value as a column update when it is a valid edit. */
function _submitColumnValue({
  value,
  previousValue,
  updateDatasetColumn,
}: {
  value: unknown;
  previousValue: unknown;
  updateDatasetColumn: ReturnType<typeof useUpdateDatasetColumn>[0];
}): void {
  const payload = _buildColumnUpdatePayload({ value, previousValue });
  if (payload) {
    updateDatasetColumn(payload);
  }
}

function _isDatasetColumn(value: unknown): value is DatasetColumn.T {
  return Model.isOfModelType(value, "DatasetColumn");
}

/**
 * Builds the update of an edited column. It holds only what the person
 * changed, so that it does not replace a change that somebody else made to the
 * other fields.
 */
function _buildColumnUpdatePayload({
  value,
  previousValue,
}: {
  value: unknown;
  previousValue: unknown;
}): ColumnUpdatePayload | undefined {
  if (!_isDatasetColumn(value) || !_isDatasetColumn(previousValue)) {
    return undefined;
  }
  const { name, dataType, description } = value;
  const data = excludeUndefinedShallow({
    name: name !== previousValue.name ? name : undefined,
    dataType: dataType !== previousValue.dataType ? dataType : undefined,
    description:
      description !== previousValue.description ? description : undefined,
  });
  return Object.keys(data).length > 0
    ? { from: previousValue, data }
    : undefined;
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
        onSubmitChange={async (value, previousValue) => {
          _submitColumnValue({
            value,
            previousValue,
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
