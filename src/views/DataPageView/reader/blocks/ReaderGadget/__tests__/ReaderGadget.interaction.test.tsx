import { where } from "@avandar/utils";
import { expect, it, vi } from "vitest";
import { uuid } from "$/lib/uuid";
import {
  createConceptPublicationFixture,
  createMapPublicationFixture,
} from "@/clients/__tests__/mapPublication.fixtures";
import { VirtualDatasetClient } from "@/clients/datasets/source-datasets/VirtualDatasetClient";
import { act, fireEvent, screen, waitFor } from "@/test-utils";
import { mockPointLayerQueries } from "@/views/GisApp/layers/useMapLayersData/__tests__/useMapLayersData.testHelpers";
import {
  AUTHOR_TITLE,
  DATASETS,
  DATASET_QUERY_KEY,
  DRAWING,
  LAYERS,
  LIVE_MAP,
  MAP_QUERY_KEY,
  VIRTUAL,
  makeDefinition,
  makeQueryClient,
  makeReader,
  moveMapAndOpenDetails,
  renderWithQueries,
  mockWithRealMapRendering,
} from "./readerGadget.testFixtures";
import { mock } from "./readerGadget.testMocks";
import type { VirtualDataset } from "$/models/datasets/VirtualDataset/VirtualDataset";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";

it.each(["map", "dataset", "roles", "focus", "reconnect"] as const)(
  "restores the camera, popup and legend after an unchanged %s recheck",
  async (check) => {
    await mockWithRealMapRendering();
    mockPointLayerQueries({
      runSpatialQueryMock: mock.runQuery,
      mappableRowCount: 1,
    });
    const reader = makeReader({ mode: "read" });
    const client = makeQueryClient();
    const { container, rerender } = renderWithQueries({
      ui: reader(),
      client,
    });
    await screen.findByRole("region", { name: AUTHOR_TITLE });
    const moved = moveMapAndOpenDetails();
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
    });

    const checkComplete = Promise.withResolvers<void>();
    mock.startLayerQueries.mockClear();
    mock.runQuery.mockClear();
    if (check === "roles") {
      mock.useRoles.mockReturnValue([
        { data_sources: "viewer" },
        false,
        { isFetching: true },
      ]);
      rerender(reader());
    } else {
      const queryKey = check === "map" ? MAP_QUERY_KEY : DATASET_QUERY_KEY;
      mock.getDatasets.mockImplementation(async () => {
        await checkComplete.promise;
        return DATASETS;
      });
      if (check === "focus") {
        client.getQueryCache().onFocus();
      } else if (check === "reconnect") {
        client.getQueryCache().onOnline();
      } else {
        void client.invalidateQueries({ queryKey });
      }
    }
    await screen.findByRole("region", { name: "Map" });
    expect(container.innerHTML).not.toContain(AUTHOR_TITLE);
    expect(screen.queryByRole("region", DRAWING)).not.toBeInTheDocument();
    expect(screen.queryByText("Clinic A")).not.toBeInTheDocument();
    expect(mock.startLayerQueries).not.toHaveBeenCalled();
    expect(mock.runQuery).not.toHaveBeenCalled();

    checkComplete.resolve();
    if (check === "roles") {
      mock.useRoles.mockReturnValue([{ data_sources: "viewer" }, false, {}]);
      rerender(reader());
    }
    await screen.findByRole("region", { name: AUTHOR_TITLE });
    expect(mock.canvas.mock.lastCall![0].view).toEqual(moved);
    expect(screen.getByText("Clinic A")).toBeVisible();
    expect(
      screen.getByRole("button", { name: "Collapse the legend" }),
    ).toBeVisible();
  },
);

it.each([
  "denial",
  "configuration change",
  "account change",
  "workspace change",
  "role change",
] as const)(
  "discards the previous map's interactions on %s",
  async (change) => {
    await mockWithRealMapRendering();
    mockPointLayerQueries({
      runSpatialQueryMock: mock.runQuery,
      mappableRowCount: 1,
    });
    const reader = makeReader({ mode: "read" });
    const client = makeQueryClient();
    const { rerender } = renderWithQueries({ ui: reader(), client });
    await screen.findByRole("region", { name: AUTHOR_TITLE });
    moveMapAndOpenDetails();
    if (change === "denial") {
      mock.getDatasets.mockResolvedValueOnce([]);
      await act(async () => {
        await client.invalidateQueries({ queryKey: DATASET_QUERY_KEY });
      });
      await screen.findByRole("region", { name: "Not available" });
      await act(async () => {
        await client.invalidateQueries({ queryKey: DATASET_QUERY_KEY });
      });
    } else if (change === "configuration change") {
      mock.getMap.mockResolvedValue({
        ...LIVE_MAP,
        config: { ...LIVE_MAP.config, layers: [LAYERS[0]!] },
      });
      await act(async () => {
        await client.invalidateQueries({ queryKey: MAP_QUERY_KEY });
      });
    } else if (change === "workspace change") {
      const workspaceId = uuid<Workspace.Id>();
      mock.getMap.mockResolvedValue({ ...LIVE_MAP, workspaceId });
      rerender(makeReader({ mode: "read", workspaceId })());
    } else {
      if (change === "account change") {
        mock.user = { id: uuid<User.Id>() };
      } else {
        mock.useRoles.mockReturnValue([{ data_sources: "editor" }, false, {}]);
      }
      rerender(reader());
    }
    await screen.findByRole("region", { name: AUTHOR_TITLE });
    expect(mock.canvas.mock.lastCall![0].view).toEqual(LIVE_MAP.config.view);
    expect(screen.queryByText("Clinic A")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Expand the legend" }),
    ).toBeVisible();
  },
);

it("Case type attributes. A reader's map is drawn only after every dataset in it has been checked.", async () => {
  const fixture = createMapPublicationFixture();
  const concept = createConceptPublicationFixture(fixture);
  mock.getMap.mockResolvedValue({
    ...LIVE_MAP,
    config: { ...LIVE_MAP.config, layers: [concept.layer] },
  });
  mock.getDatasets.mockResolvedValue([fixture.dataset]);
  mock.getMappings.mockResolvedValue(concept.datasetColumnMappings);
  const { container } = renderWithQueries({
    ui: makeReader({ mode: "read" })(),
  });
  await screen.findByRole("region", { name: "Not available" });
  expect(container.innerHTML).not.toContain(AUTHOR_TITLE);
  expect(mock.startLayerQueries).not.toHaveBeenCalled();
});

it("waits for a successful retry when the concept mapping request fails", async () => {
  const fixture = createMapPublicationFixture();
  const concept = createConceptPublicationFixture(fixture);
  mock.getMap.mockResolvedValue({
    ...LIVE_MAP,
    config: { ...LIVE_MAP.config, layers: [concept.layer] },
  });
  mock.getDatasets.mockResolvedValue([fixture.dataset]);
  mock.getAttributes.mockResolvedValue(concept.conceptAttributes);
  mock.getMappings
    .mockRejectedValueOnce(new Error("Check failed"))
    .mockResolvedValue(concept.datasetColumnMappings);
  const { container } = renderWithQueries({
    ui: makeReader({ mode: "read" })(),
  });
  const retry = await screen.findByRole("button", { name: "Try again" });
  expect(container.innerHTML).not.toContain(AUTHOR_TITLE);
  expect(mock.startLayerQueries).not.toHaveBeenCalled();
  fireEvent.click(retry);
  await screen.findByRole("region", { name: AUTHOR_TITLE });
  expect(mock.getMappings).toHaveBeenCalledTimes(2);
  expect(mock.getMap).toHaveBeenCalledOnce();
});

it("Source of a virtual dataset. A reader's map is drawn only after every dataset in it has been checked.", async () => {
  await mockWithRealMapRendering();
  const leaf = createMapPublicationFixture().dataset;
  const readable = [VIRTUAL, DATASETS[1]!];
  mock.getDatasets.mockResolvedValue(readable);
  const client = makeQueryClient();
  const sharedKey = VirtualDatasetClient.QueryKeys.getAll(
    where("dataset_id", "in", [VIRTUAL.id]),
  );
  const stale = [makeDefinition({ rawSql: "SELECT 1" })];
  client.setQueryData(sharedKey, stale);
  const fresh = Promise.withResolvers<VirtualDataset.T[]>();
  mock.getDefinitions.mockReturnValue(fresh.promise);
  const { getDataSql } = mockPointLayerQueries({
    runSpatialQueryMock: mock.runQuery,
    mappableRowCount: 1,
  });

  const { container } = renderWithQueries({
    ui: makeReader({ mode: "read" })(),
    client,
  });
  await waitFor(() => {
    expect(mock.getDefinitions).toHaveBeenCalledOnce();
  });
  expect(screen.getByRole("region", { name: "Map" })).toBeVisible();
  expect(container.innerHTML).not.toContain(AUTHOR_TITLE);
  expect(mock.canvas).not.toHaveBeenCalled();
  expect(mock.runQuery).not.toHaveBeenCalled();

  fresh.resolve([makeDefinition({ rawSql: `SELECT * FROM "${leaf.id}"` })]);
  await screen.findByRole("region", { name: "Not available" });
  expect(container.innerHTML).not.toContain(AUTHOR_TITLE);
  expect(mock.canvas).not.toHaveBeenCalled();
  expect(mock.runQuery).not.toHaveBeenCalled();
  expect(client.getQueryData(sharedKey)).toEqual(stale);

  mock.getDatasets.mockResolvedValue([...readable, leaf]);
  await act(async () => {
    await client.invalidateQueries({ queryKey: DATASET_QUERY_KEY });
  });
  expect(
    await screen.findByRole("region", { name: AUTHOR_TITLE }),
  ).toContainElement(screen.getByRole("region", DRAWING));
  await waitFor(() => {
    expect(getDataSql()).toHaveLength(2);
  });
  expect(mock.getDefinitions).toHaveBeenCalledTimes(2);
});

await vi.hoisted(async () => {
  await import("./readerGadget.testMocks");
});
