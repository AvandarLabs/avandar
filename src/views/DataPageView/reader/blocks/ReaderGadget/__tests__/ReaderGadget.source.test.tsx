import { expect, it, vi } from "vitest";
import { uuid } from "$/lib/uuid";
import { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import {
  createConceptPublicationFixture,
  createMapPublicationFixture,
} from "@/clients/__tests__/mapPublication.fixtures";
import { act, fireEvent, screen } from "@/test-utils";
import { mockPointLayerQueries } from "@/views/GisApp/layers/useMapLayersData/__tests__/useMapLayersData.testHelpers";
import {
  AUTHOR_TITLE,
  DATASETS,
  DATASET_QUERY_KEY,
  DRAWING,
  LAYERS,
  LIVE_MAP,
  VIRTUAL,
  makeDefinition,
  makeQueryClient,
  makeReader,
  moveMapAndOpenDetails,
  renderWithQueries,
  serveDefinitions,
  mockWithRealMapRendering,
} from "./readerGadget.testFixtures";
import { mock } from "./readerGadget.testMocks";
import type { Workspace } from "$/models/Workspace/Workspace";

it.each(["map", "virtual SQL"] as const)(
  "Case-type source in the %s. A reader's map is drawn only after every dataset in it has been checked.",
  async (source) => {
    const fixture = createMapPublicationFixture();
    const concept = createConceptPublicationFixture(fixture);
    const mapped = { ...VIRTUAL, id: fixture.dataset.id };
    const leaf = createMapPublicationFixture().dataset;
    const readable = [VIRTUAL, DATASETS[1]!, mapped];
    mock.getDatasets.mockResolvedValue(readable);
    mock.getAttributes.mockResolvedValue(concept.conceptAttributes);
    mock.getMappings.mockResolvedValue(concept.datasetColumnMappings);
    if (source === "map") {
      mock.getMap.mockResolvedValue({
        ...LIVE_MAP,
        config: { ...LIVE_MAP.config, layers: [concept.layer, LAYERS[1]!] },
      });
    }
    serveDefinitions([
      makeDefinition({
        rawSql: `SELECT * FROM "concept_${concept.conceptAttributes[0]!.conceptId}"`,
      }),
      makeDefinition({
        datasetId: mapped.id,
        rawSql: `SELECT * FROM "${leaf.id}"`,
      }),
    ]);
    const client = makeQueryClient();
    const { container } = renderWithQueries({
      ui: makeReader({ mode: "read" })(),
      client,
    });
    await screen.findByRole("region", { name: "Not available" });
    expect(container.innerHTML).not.toContain(AUTHOR_TITLE);
    expect(mock.startLayerQueries).not.toHaveBeenCalled();
    expect(mock.getDefinitions).toHaveBeenCalledTimes(source === "map" ? 1 : 2);
    expect(mock.getMappings).toHaveBeenCalledOnce();

    mock.getDatasets.mockResolvedValue([...readable, leaf]);
    await act(async () => {
      await client.invalidateQueries({ queryKey: DATASET_QUERY_KEY });
    });
    expect(
      await screen.findByRole("region", { name: AUTHOR_TITLE }),
    ).toContainElement(screen.getByRole("region", DRAWING));
  },
);

it.each([
  ["missing definition", []],
  [
    "ambiguous definition",
    [
      makeDefinition({ rawSql: "SELECT * FROM missing" }),
      makeDefinition({ rawSql: "SELECT 1" }),
    ],
  ],
  ["unknown table", [makeDefinition({ rawSql: "SELECT * FROM missing" })]],
  [
    "unknown case type",
    [makeDefinition({ rawSql: `SELECT * FROM "concept_${uuid()}"` })],
  ],
  ["cycle", [makeDefinition({ rawSql: `SELECT * FROM "${VIRTUAL.id}"` })]],
  [
    "different workspace",
    [
      {
        ...makeDefinition({ rawSql: "SELECT 1" }),
        workspaceId: uuid<Workspace.Id>(),
      },
    ],
  ],
] as const)(
  "Virtual dataset with source %s. A reader's map is drawn only after every dataset in it has been checked.",
  async (_label, definitions) => {
    mock.getDatasets.mockResolvedValue([VIRTUAL, DATASETS[1]!]);
    mock.getDefinitions.mockResolvedValue(definitions);
    const { container } = renderWithQueries({
      ui: makeReader({ mode: "read" })(),
    });
    await screen.findByRole("region", { name: "Not available" });
    expect(container.innerHTML).not.toContain(AUTHOR_TITLE);
    expect(mock.startLayerQueries).not.toHaveBeenCalled();
    expect(mock.getDefinitions).toHaveBeenCalledOnce();
  },
);

it("retries a failed virtual definition check without reloading the map or catalog", async () => {
  mock.getDatasets.mockResolvedValue([VIRTUAL, DATASETS[1]!]);
  mock.getDefinitions
    .mockRejectedValueOnce(new Error("Check failed"))
    .mockResolvedValue([
      makeDefinition({
        rawSql: "SELECT * FROM (VALUES (1, 2)) AS points(lat, lon)",
      }),
    ]);
  const { container } = renderWithQueries({
    ui: makeReader({ mode: "print" })(),
  });
  const retry = await screen.findByRole("button", { name: "Try again" });
  expect(container.innerHTML).not.toContain(AUTHOR_TITLE);
  expect(mock.startLayerQueries).not.toHaveBeenCalled();
  fireEvent.click(retry);
  await screen.findByRole("region", { name: AUTHOR_TITLE });
  expect(mock.getDefinitions).toHaveBeenCalledTimes(2);
  expect(mock.getMap).toHaveBeenCalledOnce();
  expect(mock.getDatasets).toHaveBeenCalledOnce();
});

it("uses a different authored bookmark on the same map after the reader pans", async () => {
  await mockWithRealMapRendering();
  mockPointLayerQueries({
    runSpatialQueryMock: mock.runQuery,
    mappableRowCount: 1,
  });
  const north = AvaMapConfig.makeBookmark({
    name: "North",
    view: { center: [3, 51], zoom: 7 },
  });
  const south = AvaMapConfig.makeBookmark({
    name: "South",
    view: { center: [4, 42], zoom: 8 },
  });
  mock.getMap.mockResolvedValue({
    ...LIVE_MAP,
    config: { ...LIVE_MAP.config, bookmarks: [north, south] },
  });
  const reader = (bookmark: AvaMapConfig.Bookmark) => {
    return makeReader({
      mode: "read",
      view: { type: "bookmark", bookmarkId: bookmark.id },
    })();
  };
  const { rerender } = renderWithQueries({ ui: reader(north) });
  await screen.findByRole("region", DRAWING);
  expect(mock.canvas.mock.lastCall![0].view).toEqual(north.view);
  const moved = moveMapAndOpenDetails();
  expect(mock.canvas.mock.lastCall![0].view).toEqual(moved);
  rerender(reader(south));
  await screen.findByRole("region", DRAWING);
  expect(mock.canvas.mock.lastCall![0].view).toEqual(south.view);
  act(() => {
    mock.canvas.mock.lastCall![0].onViewChange?.(moved);
  });
  rerender(makeReader({ mode: "read" })());
  await screen.findByRole("region", DRAWING);
  expect(mock.canvas.mock.lastCall![0].view).toEqual(LIVE_MAP.config.view);
  rerender(reader(north));
  await screen.findByRole("region", DRAWING);
  expect(mock.canvas.mock.lastCall![0].view).toEqual(north.view);
});

await vi.hoisted(async () => {
  await import("./readerGadget.testMocks");
});
