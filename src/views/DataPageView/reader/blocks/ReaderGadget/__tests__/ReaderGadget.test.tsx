import { where } from "@avandar/utils";
import { expect, it, vi } from "vitest";
import { uuid } from "$/lib/uuid";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { createResolvedFixture } from "@/clients/maps/MapLayerSpatialQuery/getResolvedMapLayerMetadata/__tests__/getResolvedMapLayerMetadata.fixtures";
import { act, fireEvent, screen, waitFor } from "@/test-utils";
import { createSpatialEnvelopeResult } from "@/views/GisApp/layers/useMapLayersData/__tests__/useMapLayersData.testHelpers";
import {
  AUTHOR_TITLE,
  DATASETS,
  DATASET_QUERY_KEY,
  DRAWING,
  LIVE_MAP,
  MAP_QUERY_KEY,
  WORKSPACE_ID,
  makeQueryClient,
  makeReader,
  renderWithQueries,
  mockWithRealMapRendering,
} from "./readerGadget.testFixtures";
import { mock } from "./readerGadget.testMocks";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { Workspace } from "$/models/Workspace/Workspace";

it("Initial drawing. A reader's map is drawn only after every dataset in it has been checked.", async () => {
  const client = makeQueryClient();
  const reader = makeReader({ mode: "read" });
  const previous = renderWithQueries({ ui: reader(), client });
  await screen.findByRole("region", { name: AUTHOR_TITLE });
  previous.unmount();
  mock.startLayerQueries.mockClear();
  client.setQueryData(MAP_QUERY_KEY, LIVE_MAP);
  client.setQueryData(DATASET_QUERY_KEY, DATASETS);
  const access = Promise.withResolvers<Dataset.T[]>();
  mock.getDatasets.mockReturnValueOnce(access.promise);

  const { container } = renderWithQueries({ ui: reader(), client });
  await waitFor(() => {
    expect(mock.getDatasets).toHaveBeenCalledTimes(2);
  });
  expect(mock.getMap).toHaveBeenCalledTimes(2);
  expect(screen.getByRole("region", { name: "Map" })).toBeVisible();
  expect(container.innerHTML).not.toContain(AUTHOR_TITLE);
  expect(mock.startLayerQueries).not.toHaveBeenCalled();

  access.resolve(DATASETS.slice(0, 1));
  expect(
    await screen.findByRole("region", { name: "Not available" }),
  ).toBeVisible();
  expect(container.innerHTML).not.toContain(AUTHOR_TITLE);
  expect(mock.startLayerQueries).not.toHaveBeenCalled();
});

it.each(["map", "dataset"] as const)(
  "retries a failed %s request",
  async (check) => {
    const failedCheck = check === "map" ? mock.getMap : mock.getDatasets;
    failedCheck.mockRejectedValueOnce(new Error("Check failed"));
    const { container } = renderWithQueries({
      ui: makeReader({ mode: "read" })(),
    });
    const retry = await screen.findByRole("button", { name: "Try again" });
    expect(screen.getByText("This couldn't load.")).toBeVisible();
    expect(container.innerHTML).not.toContain(AUTHOR_TITLE);
    expect(mock.startLayerQueries).not.toHaveBeenCalled();
    fireEvent.click(retry);
    expect(
      await screen.findByRole("region", { name: AUTHOR_TITLE }),
    ).toContainElement(screen.getByRole("region", DRAWING));
    expect(mock.getDatasets).toHaveBeenCalledTimes(check === "dataset" ? 2 : 1);
    expect(mock.getMap).toHaveBeenCalledTimes(check === "map" ? 2 : 1);
  },
);

it.each([
  { mode: "read", height: 360 },
  { mode: "print", height: undefined },
] as const)(
  "$mode mode. A reader's map is drawn only after every dataset in it has been checked.",
  async ({ mode, height }) => {
    const access = Promise.withResolvers<Dataset.T[]>();
    mock.getDatasets.mockReturnValueOnce(access.promise);
    const reader = makeReader({ height, mode });
    const { container } = renderWithQueries({ ui: reader() });
    const gadget = container.querySelector<HTMLElement>('[data-tile-id="map"]');
    expect(gadget?.style.getPropertyValue("--block-height")).toBe(
      height ? `${height}px` : "",
    );
    expect(gadget?.style.getPropertyValue("--usual-height")).toBe("420px");
    expect(screen.getByRole("region", { name: "Map" })).toBeVisible();
    expect(container.innerHTML).not.toContain(AUTHOR_TITLE);
    expect(mock.startLayerQueries).not.toHaveBeenCalled();

    await waitFor(() => {
      expect(mock.getDatasets).toHaveBeenCalled();
    });
    access.resolve(DATASETS.slice(0, 1));
    expect(
      await screen.findByRole("region", { name: "Not available" }),
    ).toHaveTextContent("Not available");
    expect(container.innerHTML).not.toContain(AUTHOR_TITLE);
    expect(container.querySelector('[data-tile-id="map"]')).toBe(gadget);
    expect(mock.startLayerQueries).not.toHaveBeenCalled();
  },
);

it("Title and drawing. A reader's map is drawn only after every dataset in it has been checked.", async () => {
  renderWithQueries({ ui: makeReader({ mode: "read" })() });
  expect(
    await screen.findByRole("region", { name: AUTHOR_TITLE }),
  ).toContainElement(screen.getByRole("region", DRAWING));
  expect(screen.getByText(AUTHOR_TITLE)).toBeVisible();
  expect(mock.startLayerQueries).toHaveBeenCalled();
  expect(mock.getDatasets).toHaveBeenCalledOnce();
  expect(mock.getMap).toHaveBeenCalledOnce();
});

it("keeps the fallback jitter salt when the same map widget rerenders", async () => {
  mock.getSalt.mockResolvedValue(undefined);
  const reader = makeReader({ mode: "read" });
  const { rerender } = renderWithQueries({ ui: reader() });
  await screen.findByRole("region", DRAWING);
  const jitterSalt = mock.startLayerQueries.mock.lastCall?.[0]?.jitterSalt;
  expect(jitterSalt).toBeTruthy();
  mock.startLayerQueries.mockClear();

  rerender(reader());
  expect(mock.startLayerQueries).toHaveBeenCalledWith(
    expect.objectContaining({ jitterSalt }),
  );
  expect(mock.getSalt).toHaveBeenCalledOnce();
});

it("Boundary layer. A reader's map is drawn only after every dataset in it has been checked.", async () => {
  await mockWithRealMapRendering();
  const fixture = createResolvedFixture();
  const sourceColumns = [fixture.sourceKeyColumn, fixture.measureDatasetColumn];
  const columnKey = DatasetColumnClient.QueryKeys.getAll(
    where("workspace_id", "eq", WORKSPACE_ID),
  );
  const client = makeQueryClient();
  client.setQueryData(DATASET_QUERY_KEY, [fixture.sourceDataset]);
  client.setQueryData(columnKey, sourceColumns);
  mock.getMap.mockResolvedValue({
    ...LIVE_MAP,
    config: { ...LIVE_MAP.config, layers: [fixture.layer] },
  });
  mock.getDatasets.mockResolvedValue([
    fixture.sourceDataset,
    fixture.boundaryDataset,
  ]);
  mock.getColumns.mockResolvedValue([
    ...sourceColumns,
    fixture.geometryColumn,
    fixture.keyColumn,
  ]);
  mock.runQuery.mockResolvedValue(createSpatialEnvelopeResult([]));

  renderWithQueries({ ui: makeReader({ mode: "read" })(), client });
  await screen.findByRole("region", DRAWING);
  await waitFor(() => {
    const errors = client
      .getQueryCache()
      .getAll()
      .flatMap(({ state }) => {
        return state.error ? [state.error] : [];
      });
    expect(errors).toEqual([]);
    expect(mock.runQuery).toHaveBeenCalledOnce();
  });
  expect(client.getQueryData(DATASET_QUERY_KEY)).toEqual([
    fixture.sourceDataset,
  ]);
  expect(client.getQueryData(columnKey)).toEqual(sourceColumns);
});

it("retries only the failed boundary column lookup before drawing", async () => {
  const fixture = createResolvedFixture();
  mock.getMap.mockResolvedValue({
    ...LIVE_MAP,
    config: { ...LIVE_MAP.config, layers: [fixture.layer] },
  });
  mock.getDatasets.mockResolvedValue([
    fixture.sourceDataset,
    fixture.boundaryDataset,
  ]);
  mock.getColumns
    .mockRejectedValueOnce(new Error("Check failed"))
    .mockResolvedValue([
      fixture.sourceKeyColumn,
      fixture.measureDatasetColumn,
      fixture.geometryColumn,
      fixture.keyColumn,
    ]);

  const { container } = renderWithQueries({
    ui: makeReader({ mode: "print" })(),
  });
  const retry = await screen.findByRole("button", { name: "Try again" });
  expect(container.innerHTML).not.toContain(AUTHOR_TITLE);
  expect(mock.startLayerQueries).not.toHaveBeenCalled();
  fireEvent.click(retry);
  expect(
    await screen.findByRole("region", { name: AUTHOR_TITLE }),
  ).toContainElement(screen.getByRole("region", DRAWING));
  expect(mock.getColumns).toHaveBeenCalledTimes(2);
  expect(mock.getMap).toHaveBeenCalledOnce();
  expect(mock.getDatasets).toHaveBeenCalledOnce();
  expect(mock.getSalt).toHaveBeenCalledOnce();
});

it("Dataset changes. A reader's map is drawn only after every dataset in it has been checked.", async () => {
  const readableDatasets = DATASETS.slice(0, 1);
  mock.getDatasets.mockResolvedValue(readableDatasets);
  const client = makeQueryClient();
  const { container } = renderWithQueries({
    ui: makeReader({ mode: "read" })(),
    client,
  });
  const region = await screen.findByRole("region", { name: "Not available" });
  expect(region).toBeVisible();
  expect(container.innerHTML).not.toContain(AUTHOR_TITLE);
  expect(mock.startLayerQueries).not.toHaveBeenCalled();

  mock.getDatasets.mockResolvedValue(DATASETS);
  await act(async () => {
    await client.invalidateQueries({ queryKey: DATASET_QUERY_KEY });
  });
  expect(await screen.findByRole("region", { name: AUTHOR_TITLE })).toBe(
    region,
  );
  expect(region).toContainElement(screen.getByRole("region", DRAWING));
  expect(screen.getByText(AUTHOR_TITLE)).toBeVisible();
  expect(mock.startLayerQueries).toHaveBeenCalled();

  mock.startLayerQueries.mockClear();
  mock.getDatasets.mockResolvedValue(readableDatasets);
  await act(async () => {
    await client.invalidateQueries({ queryKey: DATASET_QUERY_KEY });
  });
  expect(await screen.findByRole("region", { name: "Not available" })).toBe(
    region,
  );
  expect(container.innerHTML).not.toContain(AUTHOR_TITLE);
  expect(screen.queryByRole("region", DRAWING)).not.toBeInTheDocument();
  expect(mock.startLayerQueries).not.toHaveBeenCalled();
  expect(mock.getMap).toHaveBeenCalledOnce();
  expect(mock.getDatasets).toHaveBeenCalledTimes(3);
});

it.each([
  ["missing", undefined],
  [
    "from another workspace",
    { ...LIVE_MAP, workspaceId: uuid<Workspace.Id>() },
  ],
  ["with a different id", { ...LIVE_MAP, id: uuid<AvaMap.Id>() }],
] as const)(
  "Map lookup %s. A reader's map is drawn only after every dataset in it has been checked.",
  async (_label, map) => {
    mock.getMap.mockResolvedValue(map);
    const { container } = renderWithQueries({
      ui: makeReader({ mode: "read" })(),
    });

    expect(
      await screen.findByRole("region", { name: "Not available" }),
    ).toBeVisible();
    expect(container.innerHTML).not.toContain(AUTHOR_TITLE);
    expect(mock.getDatasets).not.toHaveBeenCalled();
    expect(mock.getSalt).not.toHaveBeenCalled();
    expect(mock.startLayerQueries).not.toHaveBeenCalled();
  },
);

await vi.hoisted(async () => {
  await import("./readerGadget.testMocks");
});
