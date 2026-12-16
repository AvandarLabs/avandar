import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GlobalAppConfig } from "$/config/GlobalAppConfig";
import { uuid } from "$/lib/uuid";
import { AvandarAppProvider } from "@/components/providers/AvandarAppProvider";
import { fireEvent, render, screen } from "@/test-utils";
import { DatasetImportForm } from "../DatasetImportForm";
import { ControlledMetadataHarness } from "./ControlledMetadataHarness";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type {
  CsvDataSourceMetadata,
  DataSourceMetadata,
} from "../DatasetImportForm.types";
import type { DuckDbColumnSchema } from "@/clients/DuckDbClient/DuckDbClient.types";

const CSV_DATASET_ID = "11111111-1111-1111-1111-111111111111" as Dataset.Id;
const XLSX_DATASET_ID = "22222222-2222-2222-2222-222222222222" as Dataset.Id;

const { saveDatasetMock } = vi.hoisted(() => {
  return { saveDatasetMock: vi.fn() };
});

vi.mock("../useSaveDataset/useSaveDataset", async () => {
  return {
    ParseCsvOptions: {},
    ParseXlsxOptions: {},
    ParseGoogleSheetsOptions: {},
    useSaveDataset: () => {
      return [saveDatasetMock, false] as const;
    },
  };
});

vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return {
    DatasetClient: {
      QueryKeys: {
        getAll: (): string[] => {
          return ["datasets"];
        },
      },
    },
  };
});

vi.mock("@/lib/ui/viz/DataGrid", async () => {
  const { createElement } = await import("react");
  return {
    DataGrid: function DataGridMock() {
      return createElement("div", { "data-testid": "data-grid-mock" });
    },
  };
});

function _columnSchema({
  columnName,
  columnType,
}: {
  columnName: string;
  columnType: DuckDbColumnSchema["column_type"];
}): DuckDbColumnSchema {
  return {
    column_name: columnName,
    column_type: columnType,
    default: null,
    extra: null,
    key: null,
    null: "YES",
  };
}

function _csvDataSourceMetadata(): CsvDataSourceMetadata {
  const columns = [
    _columnSchema({ columnName: "city", columnType: "VARCHAR" }),
  ];
  return {
    sourceType: "csv_file",
    onlineStorageAllowed: true,
    sizeInBytes: 10,
    datasetLoadResult: {
      id: uuid(),
      type: "csv",
      tableName: "dataset_1",
      csvName: "dataset_1",
      numRows: 3,
      columns,
      numRejectedRows: 0,
      errors: { rejectedRows: [], rejectedScans: [] },
      csvSniff: {
        Delimiter: ",",
        Quote: '"',
        Escape: '"',
        NewLineDelimiter: "\n",
        Comment: "",
        SkipRows: 0,
        HasHeader: true,
        Columns: [{ name: "city", type: "VARCHAR" }],
        DateFormat: null,
        TimestampFormat: null,
        UserArguments: "",
        Prompt: "",
        table_name: "dataset_1",
      },
      datasetId: CSV_DATASET_ID,
      parquetData: new Blob(),
    },
    parseOptions: { type: "csv_file", numRowsToSkip: 0, delimiter: "," },
  };
}

function _xlsxDataSourceMetadata(sheetNames: string[]): DataSourceMetadata {
  const columns = [
    _columnSchema({ columnName: "city", columnType: "VARCHAR" }),
  ];
  return {
    sourceType: "xlsx_file",
    onlineStorageAllowed: true,
    sizeInBytes: 10,
    datasetLoadResult: {
      id: uuid(),
      type: "xlsx",
      tableName: "dataset_2",
      xlsxName: "dataset_2",
      numRows: 3,
      columns,
      sheet: sheetNames[0],
      datasetId: XLSX_DATASET_ID,
      availableSheetNames: sheetNames,
      parquetData: new Blob(),
    },
    parseOptions: {
      type: "xlsx_file",
      sheetName: sheetNames[0],
      hasHeader: true,
      dateFormat: null,
      timestampFormat: null,
      numRowsToSkip: 0,
    },
  };
}

describe("DatasetImportForm", () => {
  beforeEach(() => {
    saveDatasetMock.mockReset();
  });

  it("focuses the first invalid field when the form is submitted", () => {
    const { maxDatasetNameLength, maxDatasetDescriptionLength } =
      GlobalAppConfig.dataManagerApp;
    render(
      <AvandarAppProvider>
        <ControlledMetadataHarness
          initialMetadata={_csvDataSourceMetadata()}
          onRequestDataReparse={vi.fn()}
        />
      </AvandarAppProvider>,
    );
    const nameInput = screen.getByLabelText(/Dataset name/);
    const descriptionInput = screen.getByLabelText("Description");
    fireEvent.change(nameInput, {
      target: { value: "n".repeat(maxDatasetNameLength) },
    });
    fireEvent.change(descriptionInput, {
      target: { value: "d".repeat(maxDatasetDescriptionLength) },
    });

    fireEvent.submit(nameInput);
    expect(nameInput).toHaveFocus();

    fireEvent.change(nameInput, { target: { value: "cities" } });
    fireEvent.submit(nameInput);
    expect(descriptionInput).toHaveFocus();
    expect(saveDatasetMock).not.toHaveBeenCalled();
  });

  it("reparse uses parse options edited immediately before the click", () => {
    const onRequestDataReparse = vi.fn();
    const initialMetadata = _csvDataSourceMetadata();
    const metadataWithColonDelimiter: CsvDataSourceMetadata = {
      ...initialMetadata,
      parseOptions: { type: "csv_file", numRowsToSkip: 0, delimiter: ":" },
    };

    render(
      <AvandarAppProvider>
        <ControlledMetadataHarness
          initialMetadata={metadataWithColonDelimiter}
          onRequestDataReparse={onRequestDataReparse}
        />
      </AvandarAppProvider>,
    );

    fireEvent.change(screen.getByLabelText("Delimiter"), {
      target: { value: "," },
    });
    fireEvent.change(screen.getByLabelText("Number of rows to skip"), {
      target: { value: "1" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Process data again" }));

    expect(onRequestDataReparse).toHaveBeenCalledWith({
      type: "csv_file",
      numRowsToSkip: 1,
      delimiter: ",",
    });
    expect(saveDatasetMock).not.toHaveBeenCalled();
  });

  it("renders CSV parse controls and updates metadata", () => {
    const onDataSourceMetadataChange = vi.fn();
    const metadata = _csvDataSourceMetadata();
    render(
      <I18nProvider i18n={i18n}>
        <AvandarAppProvider>
          <DatasetImportForm
            rows={[{ city: "LA" }]}
            initialDatasetName="cities.csv"
            onRequestDataReparse={vi.fn()}
            onDataSourceMetadataChange={onDataSourceMetadataChange}
            dataSourceMetadata={metadata}
            parseOptions={metadata.parseOptions}
          />
        </AvandarAppProvider>
      </I18nProvider>,
    );

    expect(
      screen.queryByText("Data processed successfully"),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText("First 1 rows", { exact: false }),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Delimiter"), {
      target: { value: ";" },
    });
    expect(onDataSourceMetadataChange).toHaveBeenCalledWith(
      expect.objectContaining({
        parseOptions: expect.objectContaining({ delimiter: ";" }),
      }),
    );
  });

  it("disables sheet picker when xlsx has one sheet", () => {
    const metadata = _xlsxDataSourceMetadata(["Sheet1"]);
    render(
      <I18nProvider i18n={i18n}>
        <AvandarAppProvider>
          <DatasetImportForm
            rows={[{ city: "LA" }]}
            initialDatasetName="cities.xlsx"
            onRequestDataReparse={vi.fn()}
            onDataSourceMetadataChange={vi.fn()}
            dataSourceMetadata={metadata}
            parseOptions={metadata.parseOptions}
          />
        </AvandarAppProvider>
      </I18nProvider>,
    );

    expect(
      screen.getByLabelText("Sheet name", { selector: "input" }),
    ).toBeDisabled();
  });

  it("renders xlsx parse controls and updates header option", () => {
    const onDataSourceMetadataChange = vi.fn();
    const metadata = _xlsxDataSourceMetadata(["Sheet1", "Sheet2"]);
    render(
      <I18nProvider i18n={i18n}>
        <AvandarAppProvider>
          <DatasetImportForm
            rows={[{ city: "LA" }]}
            initialDatasetName="cities.xlsx"
            onRequestDataReparse={vi.fn()}
            onDataSourceMetadataChange={onDataSourceMetadataChange}
            dataSourceMetadata={metadata}
            parseOptions={metadata.parseOptions}
          />
        </AvandarAppProvider>
      </I18nProvider>,
    );

    expect(
      screen.getByLabelText("Sheet name", { selector: "input" }),
    ).not.toBeDisabled();
    fireEvent.click(screen.getByLabelText("The sheet has a header row"));
    expect(onDataSourceMetadataChange).toHaveBeenCalledWith(
      expect.objectContaining({
        parseOptions: expect.objectContaining({ hasHeader: false }),
      }),
    );
  });

  it("shows and hides offline-only warning while updating online storage metadata", () => {
    const onDataSourceMetadataChange = vi.fn();
    const metadata = _csvDataSourceMetadata();

    render(
      <I18nProvider i18n={i18n}>
        <AvandarAppProvider>
          <ControlledMetadataHarness
            initialMetadata={metadata}
            onRequestDataReparse={vi.fn()}
            onMetadataChange={onDataSourceMetadataChange}
          />
        </AvandarAppProvider>
      </I18nProvider>,
    );

    const warningRegex = /it will live only on this computer/i;
    const onlineStorageCheckbox = screen.getByLabelText(
      /This dataset can be stored in the cloud/i,
    );

    expect(screen.queryByText(warningRegex)).not.toBeInTheDocument();

    fireEvent.click(onlineStorageCheckbox);

    expect(screen.getByText(warningRegex)).toBeInTheDocument();
    expect(onDataSourceMetadataChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ onlineStorageAllowed: false }),
    );

    fireEvent.click(onlineStorageCheckbox);

    expect(screen.queryByText(warningRegex)).not.toBeInTheDocument();
    expect(onDataSourceMetadataChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ onlineStorageAllowed: true }),
    );
  });
});
