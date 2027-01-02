import { where } from "@avandar/utils";
import { expect, it, vi } from "vitest";
import { uuid } from "$/lib/uuid";
import { BlockFilterScope } from "$/models/DataPage/filters/BlockFilterScope/BlockFilterScope";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import {
  createConceptPublicationFixture,
  createMapLayerWithContributor,
  createMapPublicationFixture,
} from "@/clients/__tests__/mapPublication.fixtures";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { act, screen, waitFor } from "@/test-utils";
import { mockPointLayerQueries } from "@/views/GisApp/layers/useMapLayersData/__tests__/useMapLayersData.testHelpers";
import { createQueryableLayer } from "@/views/GisApp/layers/useMapLayersData/useMapLayersData.fixtures";
import { createLiveGadgetDataSource } from "../../../../gadgets/data/createLiveGadgetDataSource/createLiveGadgetDataSource";
import { GadgetFrame } from "../../../../gadgets/GadgetFrame/GadgetFrame";
import {
  AUTHOR_TITLE,
  DATASETS,
  DATASET_QUERY_KEY,
  DRAWING,
  LAYERS,
  LIVE_MAP,
  MAP,
  MAP_QUERY_KEY,
  WORKSPACE_ID,
  makeQueryClient,
  makeReader,
  renderWithQueries,
  mockWithRealMapRendering,
} from "./readerGadget.testFixtures";
import { mock } from "./readerGadget.testMocks";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";

it.each(["read", "print"] as const)(
  "Title and query in %s mode. A reader's map is drawn only after every dataset in it has been checked.",
  async (mode) => {
    const currentMap = {
      ...LIVE_MAP,
      config: {
        ...LIVE_MAP.config,
        layers: [...LAYERS, createQueryableLayer()],
      },
    };
    mock.getMap.mockResolvedValue(currentMap);
    const access = Promise.withResolvers<Dataset.T[]>();
    mock.getDatasets.mockReturnValueOnce(access.promise);
    const client = makeQueryClient();
    const { container } = renderWithQueries({
      ui: makeReader({ mode })(),
      client,
    });
    await waitFor(() => {
      expect(mock.getDatasets).toHaveBeenCalled();
    });
    expect(container.innerHTML).not.toContain(AUTHOR_TITLE);
    expect(screen.getByRole("region", { name: "Map" })).toBeVisible();
    expect(mock.startLayerQueries).not.toHaveBeenCalled();

    access.resolve(DATASETS);
    expect(
      await screen.findByRole("region", { name: "Not available" }),
    ).toBeVisible();
    expect(container.innerHTML).not.toContain(AUTHOR_TITLE);
    expect(mock.startLayerQueries).not.toHaveBeenCalled();

    mock.getMap.mockResolvedValue(LIVE_MAP);
    await act(async () => {
      await client.invalidateQueries({ queryKey: MAP_QUERY_KEY });
    });
    expect(
      await screen.findByRole("region", { name: AUTHOR_TITLE }),
    ).toContainElement(screen.getByRole("region", DRAWING));
    expect(mock.startLayerQueries).toHaveBeenLastCalledWith(
      expect.objectContaining({ avaMap: LIVE_MAP }),
    );

    mock.startLayerQueries.mockClear();
    mock.getMap.mockResolvedValue(currentMap);
    await act(async () => {
      await client.invalidateQueries({ queryKey: MAP_QUERY_KEY });
    });
    expect(
      await screen.findByRole("region", { name: "Not available" }),
    ).toBeVisible();
    expect(container.innerHTML).not.toContain(AUTHOR_TITLE);
    expect(screen.queryByRole("region", DRAWING)).not.toBeInTheDocument();
    expect(mock.startLayerQueries).not.toHaveBeenCalled();
  },
);

it("Editor to reader. A reader's map is drawn only after every dataset in it has been checked.", async () => {
  const props = {
    block: MAP,
    data: createLiveGadgetDataSource({ workspaceId: WORKSPACE_ID }),
    scope: BlockFilterScope.empty,
  };
  const { container, rerender } = renderWithQueries({
    ui: <GadgetFrame {...props} mode="edit" />,
  });
  expect(screen.getByRole("region", { name: AUTHOR_TITLE })).toBeVisible();
  expect(await screen.findByRole("region", DRAWING)).toBeVisible();
  expect(mock.getMap).toHaveBeenCalledTimes(2);
  expect(mock.getDatasets).toHaveBeenCalledOnce();
  mock.startLayerQueries.mockClear();

  mock.getDatasets.mockResolvedValue(DATASETS.slice(0, 1));
  rerender(<GadgetFrame {...props} mode="read" />);
  expect(screen.getByRole("region", { name: "Map" })).toBeVisible();
  expect(screen.queryByRole("region", DRAWING)).not.toBeInTheDocument();
  expect(
    await screen.findByRole("region", { name: "Not available" }),
  ).toBeVisible();
  expect(container.innerHTML).not.toContain(AUTHOR_TITLE);
  expect(mock.startLayerQueries).not.toHaveBeenCalled();
  expect(mock.getMap).toHaveBeenCalledTimes(3);
  expect(mock.getDatasets).toHaveBeenCalledTimes(2);
});

it.each(["account", "workspace", "role"] as const)(
  "Reader %s changes. A reader's map is drawn only after every dataset in it has been checked.",
  async (scope) => {
    const reader = makeReader({ mode: "read" });
    const { container, rerender } = renderWithQueries({ ui: reader() });
    expect(
      await screen.findByRole("region", { name: AUTHOR_TITLE }),
    ).toBeVisible();
    mock.startLayerQueries.mockClear();
    const access = Promise.withResolvers<Dataset.T[]>();
    mock.getDatasets.mockReturnValueOnce(access.promise);

    let nextReader = reader;
    if (scope === "account") {
      mock.user = { id: uuid<User.Id>() };
    } else if (scope === "workspace") {
      const workspaceId = uuid<Workspace.Id>();
      mock.getMap.mockResolvedValue({ ...LIVE_MAP, workspaceId });
      nextReader = makeReader({ mode: "read", workspaceId });
    } else {
      mock.useRoles.mockReturnValue([{ data_sources: undefined }, false, {}]);
    }
    rerender(nextReader());
    await waitFor(() => {
      expect(mock.getDatasets).toHaveBeenCalledTimes(2);
    });
    expect(screen.getByRole("region", { name: "Map" })).toBeVisible();
    expect(container.innerHTML).not.toContain(AUTHOR_TITLE);
    expect(screen.queryByRole("region", DRAWING)).not.toBeInTheDocument();
    expect(mock.startLayerQueries).not.toHaveBeenCalled();

    access.resolve(DATASETS.slice(0, 1));
    expect(
      await screen.findByRole("region", { name: "Not available" }),
    ).toBeVisible();
    expect(mock.startLayerQueries).not.toHaveBeenCalled();
  },
);

it.each(["join", "subqueryJoin", "nested"] as const)(
  "Secondary dataset in a %s. A reader's map is drawn only after every dataset in it has been checked.",
  async (kind) => {
    await mockWithRealMapRendering();
    const primary = createMapPublicationFixture();
    const secondary = createMapPublicationFixture({
      columnNames: ["group_id", "lon", "notes"],
    });
    const other = createMapPublicationFixture();
    const layer = createMapLayerWithContributor({
      layer: primary.layer,
      tableName: secondary.dataset.id,
      kind,
    });
    mock.getMap.mockResolvedValue({
      ...LIVE_MAP,
      config: { ...LIVE_MAP.config, layers: [layer, other.layer] },
    });
    mock.getDatasets.mockResolvedValue([primary.dataset, other.dataset]);
    mock.getColumns.mockResolvedValue([
      ...primary.datasetColumns,
      ...other.datasetColumns,
      ...secondary.datasetColumns,
    ]);
    const { getDataSql } = mockPointLayerQueries({
      runSpatialQueryMock: mock.runQuery,
      mappableRowCount: 1,
    });
    const client = makeQueryClient();
    const { container } = renderWithQueries({
      ui: makeReader({ mode: "read" })(),
      client,
    });

    await screen.findByRole("region", { name: "Not available" });
    expect(container.innerHTML).not.toContain(AUTHOR_TITLE);
    expect(mock.canvas).not.toHaveBeenCalled();
    expect(mock.runQuery).not.toHaveBeenCalled();

    mock.getDatasets.mockResolvedValue([
      primary.dataset,
      secondary.dataset,
      other.dataset,
    ]);
    await act(async () => {
      await client.invalidateQueries({ queryKey: DATASET_QUERY_KEY });
    });
    expect(
      await screen.findByRole("region", { name: AUTHOR_TITLE }),
    ).toContainElement(screen.getByRole("region", DRAWING));
    await waitFor(() => {
      expect(getDataSql()).toHaveLength(2);
    });
    expect(getDataSql()).toContainEqual(
      expect.stringContaining(secondary.dataset.id),
    );
    expect(getDataSql()).toContainEqual(
      expect.stringContaining(other.dataset.id),
    );
  },
);

it("Nested table references. A reader's map is drawn only after every dataset in it has been checked.", async () => {
  const layer = createMapLayerWithContributor({
    layer: LAYERS[0]!,
    tableName: "districts",
    kind: "nested",
  });
  mock.getMap.mockResolvedValue({
    ...LIVE_MAP,
    config: { ...LIVE_MAP.config, layers: [layer, LAYERS[1]!] },
  });
  const { container } = renderWithQueries({
    ui: makeReader({ mode: "print" })(),
  });
  await screen.findByRole("region", { name: "Not available" });
  expect(container.innerHTML).not.toContain(AUTHOR_TITLE);
  expect(mock.startLayerQueries).not.toHaveBeenCalled();
});

it.each(["direct", "joined"] as const)(
  "Mapped datasets for a %s case type. A reader's map is drawn only after every dataset in it has been checked.",
  async (source) => {
    const fixture = createMapPublicationFixture();
    const concept = createConceptPublicationFixture(fixture);
    const layer =
      source === "direct"
        ? concept.layer
        : createMapLayerWithContributor({
            layer: LAYERS[1]!,
            kind: "join",
            tableName: `concept_${concept.conceptAttributes[0]!.conceptId}`,
          });
    mock.getMap.mockResolvedValue({
      ...LIVE_MAP,
      config: { ...LIVE_MAP.config, layers: [layer, LAYERS[0]!] },
    });
    mock.getAttributes.mockResolvedValue(concept.conceptAttributes);
    mock.getMappings.mockResolvedValue(concept.datasetColumnMappings);
    const client = makeQueryClient();
    const { container } = renderWithQueries({
      ui: makeReader({ mode: "read" })(),
      client,
    });
    await screen.findByRole("region", { name: "Not available" });
    expect(container.innerHTML).not.toContain(AUTHOR_TITLE);
    expect(mock.startLayerQueries).not.toHaveBeenCalled();

    mock.getDatasets.mockResolvedValue([...DATASETS, fixture.dataset]);
    await act(async () => {
      await client.invalidateQueries({ queryKey: DATASET_QUERY_KEY });
    });
    expect(
      await screen.findByRole("region", { name: AUTHOR_TITLE }),
    ).toContainElement(screen.getByRole("region", DRAWING));
  },
);

it("applies the saved point layer WHERE clause", async () => {
  await mockWithRealMapRendering();
  const { layer, dataset, datasetColumns } = createMapPublicationFixture();
  const sourceColumns = datasetColumns.map(QueryColumn.makeFromDatasetColumn);
  const columnKey = DatasetColumnClient.QueryKeys.getAll(
    where("workspace_id", "eq", WORKSPACE_ID),
  );
  const client = makeQueryClient();
  client.setQueryData(columnKey, []);
  mock.getMap.mockResolvedValue({
    ...LIVE_MAP,
    config: {
      ...LIVE_MAP.config,
      layers: [
        {
          ...layer,
          source: {
            ...layer.source,
            sourceColumns,
            filters: {
              type: "group",
              combinator: "AND",
              rules: [
                {
                  type: "rule",
                  columnId: sourceColumns[2]!.id,
                  operator: "=",
                  value: "Open",
                },
              ],
            },
          },
        },
      ],
    },
  });
  mock.getDatasets.mockResolvedValue([dataset]);
  mock.getColumns.mockResolvedValue(datasetColumns);
  const { getDataSql } = mockPointLayerQueries({
    runSpatialQueryMock: mock.runQuery,
    mappableRowCount: 1,
  });

  renderWithQueries({ ui: makeReader({ mode: "read" })(), client });
  await waitFor(() => {
    expect(getDataSql()).toHaveLength(1);
  });
  expect(getDataSql()[0]).toContain(`where lower("notes") = lower('Open')`);
  expect(client.getQueryData(columnKey)).toEqual([]);
});

await vi.hoisted(async () => {
  await import("./readerGadget.testMocks");
});
