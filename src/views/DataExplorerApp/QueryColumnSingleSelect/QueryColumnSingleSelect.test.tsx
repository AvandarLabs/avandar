import { Model } from "@avandar/models";
import { beforeEach, expect, it, vi } from "vitest";
import { uuid } from "$/lib/uuid";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { render, screen } from "@/test-utils";
import { QueryColumnSingleSelect } from "@/views/DataExplorerApp/QueryColumnSingleSelect/QueryColumnSingleSelect";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { Concept } from "$/models/ontology/Concept/Concept";
import type { ConceptAttribute } from "$/models/ontology/ConceptAttribute/ConceptAttribute";
import type { Workspace } from "$/models/Workspace/Workspace";

type ColumnsQueryState = {
  data: unknown[] | undefined;
  isLoading: boolean;
  isSuccess: boolean;
};

/**
 * What each column client's `useGetAll` returns. The mocks ignore `enabled`,
 * so a query for the other kind of source keeps returning its last columns,
 * the way a cached or placeholder result would.
 */
const clientState = vi.hoisted(() => {
  return {
    datasetColumns: {
      data: [],
      isLoading: false,
      isSuccess: true,
    } as ColumnsQueryState,
    conceptAttributes: {
      data: [],
      isLoading: false,
      isSuccess: true,
    } as ColumnsQueryState,
  };
});

vi.mock("@/clients/datasets/DatasetColumnClient", () => {
  return {
    DatasetColumnClient: {
      useGetAll: () => {
        const { data, isLoading, isSuccess } = clientState.datasetColumns;
        return [data, isLoading, { isSuccess, isPlaceholderData: false }];
      },
    },
  };
});

vi.mock("@/clients/ontology/ConceptAttributeClient", () => {
  return {
    ConceptAttributeClient: {
      useGetAll: () => {
        const { data, isLoading, isSuccess } = clientState.conceptAttributes;
        return [data, isLoading, { isSuccess, isPlaceholderData: false }];
      },
    },
  };
});

const LOADING_STATE: ColumnsQueryState = {
  data: undefined,
  isLoading: true,
  isSuccess: false,
};

const FAILED_STATE: ColumnsQueryState = {
  data: undefined,
  isLoading: false,
  isSuccess: false,
};

function _createDatasetColumn(): DatasetColumn.T {
  const timestamp = new Date().toISOString();
  return Model.make("DatasetColumn", {
    id: uuid<DatasetColumn.Id>(),
    datasetId: uuid<Dataset.Id>(),
    workspaceId: uuid<Workspace.Id>(),
    createdAt: timestamp,
    updatedAt: timestamp,
    name: "boundary_key",
    originalName: "boundary_key",
    originalDataType: "VARCHAR",
    dataType: "varchar",
    detectedDataType: "VARCHAR",
    description: undefined,
    columnIdx: 0,
  });
}

function _createConceptAttribute(): ConceptAttribute.T {
  const timestamp = new Date().toISOString();
  return Model.make("ConceptAttribute", {
    id: uuid<ConceptAttribute.Id>(),
    conceptId: uuid<Concept.Id>(),
    workspaceId: uuid<Workspace.Id>(),
    name: "district",
    description: undefined,
    createdAt: timestamp,
    updatedAt: timestamp,
    dataType: "varchar",
    mappingType: "dataset_column",
    isLabel: false,
    isIdentifier: false,
    allowManualEdit: false,
    isArray: false,
    bucketGrain: undefined,
  });
}

function _renderDatasetSelect(options: {
  datasetColumn: DatasetColumn.T;
  onChange: (column: QueryColumn.T | null) => void;
}): void {
  const { datasetColumn, onChange } = options;
  render(
    <QueryColumnSingleSelect
      label="Column"
      placeholder="Select a column"
      dataSourceId={{ __type: "Dataset", id: datasetColumn.datasetId }}
      value={QueryColumn.makeFromDatasetColumn(datasetColumn)}
      onChange={onChange}
    />,
  );
}

function _renderConceptSelect(options: {
  attribute: ConceptAttribute.T;
  onChange: (column: QueryColumn.T | null) => void;
}): void {
  const { attribute, onChange } = options;
  render(
    <QueryColumnSingleSelect
      label="Column"
      placeholder="Select a column"
      dataSourceId={{ __type: "Concept", id: attribute.conceptId }}
      value={QueryColumn.makeFromConceptAttributes([attribute])[0]}
      onChange={onChange}
    />,
  );
}

beforeEach(() => {
  clientState.datasetColumns = { data: [], isLoading: false, isSuccess: true };
  clientState.conceptAttributes = {
    data: [],
    isLoading: false,
    isSuccess: true,
  };
});

it("keeps a controlled selection while its base column remains available", () => {
  const datasetColumn = _createDatasetColumn();
  const onChange = vi.fn();
  clientState.datasetColumns.data = [datasetColumn];

  _renderDatasetSelect({ datasetColumn, onChange });

  expect(onChange).not.toHaveBeenCalled();
});

it("clears a controlled selection when its base column is unavailable", () => {
  const datasetColumn = _createDatasetColumn();
  const onChange = vi.fn();

  _renderDatasetSelect({ datasetColumn, onChange });

  expect(onChange).toHaveBeenCalledWith(null);
});

it.each([
  { state: "loading", queryState: LOADING_STATE },
  { state: "failed", queryState: FAILED_STATE },
])(
  "keeps a controlled selection while its dataset's columns are $state",
  ({ queryState }) => {
    const datasetColumn = _createDatasetColumn();
    const onChange = vi.fn();
    clientState.datasetColumns = queryState;

    _renderDatasetSelect({ datasetColumn, onChange });

    expect(onChange).not.toHaveBeenCalled();
  },
);

it("shows a controlled selection's column name while its dataset's columns load", () => {
  clientState.datasetColumns = LOADING_STATE;

  _renderDatasetSelect({
    datasetColumn: _createDatasetColumn(),
    onChange: vi.fn(),
  });

  expect(screen.getByRole("combobox", { name: "Column" })).toHaveValue(
    "boundary_key",
  );
});

it("clears a controlled selection that isColumnSelectable rejects once columns load", () => {
  const datasetColumn = _createDatasetColumn();
  const onChange = vi.fn();
  clientState.datasetColumns.data = [datasetColumn];

  render(
    <QueryColumnSingleSelect
      label="Column"
      placeholder="Select a column"
      dataSourceId={{ __type: "Dataset", id: datasetColumn.datasetId }}
      value={QueryColumn.makeFromDatasetColumn(datasetColumn)}
      onChange={onChange}
      isColumnSelectable={() => {
        return false;
      }}
    />,
  );

  expect(onChange).toHaveBeenCalledWith(null);
});

it("clears a controlled selection when its data source is removed", () => {
  const onChange = vi.fn();

  render(
    <QueryColumnSingleSelect
      label="Column"
      placeholder="Select a column"
      dataSourceId={undefined}
      value={QueryColumn.makeFromDatasetColumn(_createDatasetColumn())}
      onChange={onChange}
    />,
  );

  expect(onChange).toHaveBeenCalledWith(null);
});

it("clears a selection missing from a newly picked dataset only once that dataset's columns load", () => {
  const datasetColumn = _createDatasetColumn();
  const selectedColumn = QueryColumn.makeFromDatasetColumn(datasetColumn);
  const nextDatasetId = uuid<Dataset.Id>();
  const onChange = vi.fn();
  clientState.datasetColumns.data = [datasetColumn];
  const { rerender } = render(
    <QueryColumnSingleSelect
      label="Column"
      placeholder="Select a column"
      dataSourceId={{ __type: "Dataset", id: datasetColumn.datasetId }}
      value={selectedColumn}
      onChange={onChange}
    />,
  );

  clientState.datasetColumns = LOADING_STATE;
  rerender(
    <QueryColumnSingleSelect
      label="Column"
      placeholder="Select a column"
      dataSourceId={{ __type: "Dataset", id: nextDatasetId }}
      value={selectedColumn}
      onChange={onChange}
    />,
  );
  expect(onChange).not.toHaveBeenCalled();

  clientState.datasetColumns = { data: [], isLoading: false, isSuccess: true };
  rerender(
    <QueryColumnSingleSelect
      label="Column"
      placeholder="Select a column"
      dataSourceId={{ __type: "Dataset", id: nextDatasetId }}
      value={selectedColumn}
      onChange={onChange}
    />,
  );
  expect(onChange).toHaveBeenCalledWith(null);
});

it("clears a dataset column selection once a newly picked case type's fields load", () => {
  const datasetColumn = _createDatasetColumn();
  const attribute = _createConceptAttribute();
  const onChange = vi.fn();
  // The dataset query keeps answering with its last columns, as a cached or
  // placeholder result does after the source changes.
  clientState.datasetColumns.data = [datasetColumn];
  clientState.conceptAttributes.data = [attribute];

  render(
    <QueryColumnSingleSelect
      label="Column"
      placeholder="Select a column"
      dataSourceId={{ __type: "Concept", id: attribute.conceptId }}
      value={QueryColumn.makeFromDatasetColumn(datasetColumn)}
      onChange={onChange}
    />,
  );

  expect(onChange).toHaveBeenCalledWith(null);
});

it("keeps a case type field selection while it remains available", () => {
  const attribute = _createConceptAttribute();
  const onChange = vi.fn();
  clientState.conceptAttributes.data = [attribute];

  _renderConceptSelect({ attribute, onChange });

  expect(onChange).not.toHaveBeenCalled();
});

it.each([
  { state: "loading", queryState: LOADING_STATE },
  { state: "failed", queryState: FAILED_STATE },
])(
  "keeps a case type field selection while the case type's fields are $state",
  ({ queryState }) => {
    const onChange = vi.fn();
    clientState.conceptAttributes = queryState;

    _renderConceptSelect({ attribute: _createConceptAttribute(), onChange });

    expect(onChange).not.toHaveBeenCalled();
  },
);

it("clears a case type field selection once the case type's fields load without it", () => {
  const onChange = vi.fn();

  _renderConceptSelect({ attribute: _createConceptAttribute(), onChange });

  expect(onChange).toHaveBeenCalledWith(null);
});
