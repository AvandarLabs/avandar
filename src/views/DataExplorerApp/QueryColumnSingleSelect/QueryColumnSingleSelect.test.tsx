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
  fetchStatus: "fetching" | "paused" | "idle";
};

/** What each column client's `useGetAll` returns. */
const clientState = vi.hoisted(
  (): {
    datasetColumns: ColumnsQueryState;
    conceptAttributes: ColumnsQueryState;
  } => {
    return {
      datasetColumns: {
        data: [],
        isLoading: false,
        isSuccess: true,
        fetchStatus: "idle",
      },
      conceptAttributes: {
        data: [],
        isLoading: false,
        isSuccess: true,
        fetchStatus: "idle",
      },
    };
  },
);

vi.mock("@/clients/datasets/DatasetColumnClient", () => {
  return {
    DatasetColumnClient: {
      useGetAll: () => {
        const { data, isLoading, isSuccess, fetchStatus } =
          clientState.datasetColumns;
        return [data, isLoading, { data, isSuccess, fetchStatus }];
      },
    },
  };
});

vi.mock("@/clients/ontology/ConceptAttributeClient", () => {
  return {
    ConceptAttributeClient: {
      useGetAll: () => {
        const { data, isLoading, isSuccess, fetchStatus } =
          clientState.conceptAttributes;
        return [data, isLoading, { data, isSuccess, fetchStatus }];
      },
    },
  };
});

function _makeLoadedState(data: unknown[]): ColumnsQueryState {
  return { data, isLoading: false, isSuccess: true, fetchStatus: "idle" };
}

const LOADING_STATE: ColumnsQueryState = {
  data: undefined,
  isLoading: true,
  isSuccess: false,
  fetchStatus: "fetching",
};

const FAILED_STATE: ColumnsQueryState = {
  data: undefined,
  isLoading: false,
  isSuccess: false,
  fetchStatus: "idle",
};

function _createDatasetColumn(name = "boundary_key"): DatasetColumn.T {
  const timestamp = new Date().toISOString();
  return Model.make("DatasetColumn", {
    id: uuid<DatasetColumn.Id>(),
    datasetId: uuid<Dataset.Id>(),
    workspaceId: uuid<Workspace.Id>(),
    createdAt: timestamp,
    updatedAt: timestamp,
    name,
    originalName: name,
    originalDataType: "VARCHAR",
    dataType: "varchar",
    detectedDataType: "VARCHAR",
    description: undefined,
    columnIdx: 0,
  });
}

function _createConceptAttribute(name = "district"): ConceptAttribute.T {
  const timestamp = new Date().toISOString();
  return Model.make("ConceptAttribute", {
    id: uuid<ConceptAttribute.Id>(),
    conceptId: uuid<Concept.Id>(),
    workspaceId: uuid<Workspace.Id>(),
    name,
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
  clientState.datasetColumns = _makeLoadedState([]);
  clientState.conceptAttributes = _makeLoadedState([]);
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
  clientState.datasetColumns.data = [_createDatasetColumn("district")];

  _renderDatasetSelect({ datasetColumn, onChange });

  expect(onChange).toHaveBeenCalledWith(null);
});

it.each<{ state: string; queryState: ColumnsQueryState }>([
  { state: "loading", queryState: LOADING_STATE },
  { state: "failed", queryState: FAILED_STATE },
  { state: "empty", queryState: _makeLoadedState([]) },
  {
    state: "cached and refetching without it",
    queryState: {
      ..._makeLoadedState([_createDatasetColumn("district")]),
      fetchStatus: "fetching",
    },
  },
  {
    state: "cached without it and paused before refetching",
    queryState: {
      ..._makeLoadedState([_createDatasetColumn("district")]),
      fetchStatus: "paused",
    },
  },
  {
    state: "cached without it and failed to refetch",
    queryState: {
      ..._makeLoadedState([_createDatasetColumn("district")]),
      isSuccess: false,
    },
  },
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

  clientState.datasetColumns = _makeLoadedState([
    _createDatasetColumn("district"),
  ]);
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

it("clears a case type field selection that shares its id with a loaded dataset column", () => {
  const sharedId = uuid();
  const datasetColumn = {
    ..._createDatasetColumn(),
    id: uuid<DatasetColumn.Id>(sharedId),
  };
  const attribute = {
    ..._createConceptAttribute(),
    id: uuid<ConceptAttribute.Id>(sharedId),
  };
  const onChange = vi.fn();
  clientState.datasetColumns.data = [datasetColumn];

  render(
    <QueryColumnSingleSelect
      label="Column"
      placeholder="Select a column"
      dataSourceId={{ __type: "Dataset", id: datasetColumn.datasetId }}
      value={QueryColumn.makeFromConceptAttributes([attribute])[0]}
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
  { state: "empty", queryState: _makeLoadedState([]) },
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
  clientState.conceptAttributes.data = [_createConceptAttribute("region")];

  _renderConceptSelect({ attribute: _createConceptAttribute(), onChange });

  expect(onChange).toHaveBeenCalledWith(null);
});
