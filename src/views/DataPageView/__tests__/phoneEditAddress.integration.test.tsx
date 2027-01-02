import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { createMapPublicationFixture } from "@/clients/__tests__/mapPublication.fixtures";
import { mockPointLayerQueries } from "@/views/GisApp/layers/useMapLayersData/__tests__/useMapLayersData.testHelpers";
import * as layerQuery from "@/views/GisApp/layers/useMapLayersData/runMapLayerQuery/runMapLayerQuery";
import {
  DRAWING,
  LIVE_MAP,
  MAP,
  makeDefinition,
  mockWithRealMapRendering,
  serveDefinitions,
} from "../reader/blocks/ReaderGadget/__tests__/readerGadget.testFixtures";
import { mock } from "../reader/blocks/ReaderGadget/__tests__/readerGadget.testMocks";
import {
  draftFixtureState,
  openSavedPage,
  USER_ID,
} from "../SavedDataPageView/__tests__/savedPageOpeningFixture";
import * as saving from "../storage/useDataPageSaving/useDataPageSaving";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";

const WORKSPACE_ID = "workspace" as Workspace.Id;

function _setTouchScreen({
  width,
  height,
}: {
  width: number;
  height: number;
}): void {
  vi.spyOn(window.screen, "width", "get").mockReturnValue(width);
  vi.spyOn(window.screen, "height", "get").mockReturnValue(height);
  const matchMedia = window.matchMedia.bind(window);
  vi.spyOn(window, "matchMedia").mockImplementation((query) => {
    const result = matchMedia(query);
    return query === "(pointer: coarse)"
      ? { ...result, matches: true }
      : result;
  });
}

beforeEach(() => {
  const user = { id: USER_ID as User.Id, email: "test@example.test" };
  mock.user = user;
});

afterEach(() => {
  vi.restoreAllMocks();
});

it.each([
  [375, 812],
  [812, 375],
])(
  "opens the phone reader without a saving session at %i by %i",
  async (width, height) => {
    _setTouchScreen({ width, height });
    const openSaver = vi.spyOn(saving, "useDataPageSaving");
    await openSavedPage();

    expect(await screen.findByRole("article", { name: "Meals" })).toBeVisible();
    expect(
      screen.getByText("Open this page on a computer to edit it."),
    ).toBeVisible();
    expect(screen.queryByRole("radio", { name: "Edit" })).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Back to editing" }),
    ).toBeNull();
    expect(screen.queryByRole("textbox", { name: "Page title" })).toBeNull();
    expect
      .soft(screen.queryByRole("button", { name: "Page setup" }))
      .toBeNull();
    expect
      .soft(document.querySelectorAll('[contenteditable="true"]'))
      .toHaveLength(0);
    expect(openSaver).not.toHaveBeenCalled();
  },
);

it("keeps the editor on a touch tablet", async () => {
  _setTouchScreen({ width: 768, height: 1024 });
  await openSavedPage();

  expect(
    await screen.findByRole("textbox", { name: "Page title" }),
  ).toBeVisible();
  expect(screen.getByRole("radio", { name: "Edit" })).toBeChecked();
});

it("shows readable newer content with its reload notice on a phone", async () => {
  _setTouchScreen({ width: 375, height: 812 });
  const openSaver = vi.spyOn(saving, "useDataPageSaving");
  draftFixtureState.documentJson = {
    ...DataPageDocument.makeEmpty(),
    version: 2,
    header: { title: "Meals" },
    blocks: [
      {
        type: "paragraph",
        id: "served",
        content: [{ type: "text", text: "Meals served today" }],
      },
      { type: "future-block", id: "future-id" },
    ],
  };
  await openSavedPage();

  const article = await screen.findByRole("article", { name: "Meals" });
  expect(within(article).getByText("Meals served today")).toBeVisible();
  expect(screen.getByRole("button", { name: "Reload to edit" })).toBeVisible();
  expect(openSaver).not.toHaveBeenCalled();
});

function _setMap(includeNestedLayer: boolean): void {
  const primary = createMapPublicationFixture();
  const secondary = createMapPublicationFixture();
  const missing = createMapPublicationFixture();
  const virtual = {
    ...secondary.dataset,
    workspaceId: WORKSPACE_ID,
    sourceType: "virtual",
  } as const;
  const virtualLayer = {
    ...secondary.layer,
    source: { ...secondary.layer.source, dataSource: virtual },
  };
  const layers = includeNestedLayer
    ? [primary.layer, virtualLayer]
    : [primary.layer];
  mock.getMap.mockResolvedValue({
    ...LIVE_MAP,
    workspaceId: WORKSPACE_ID,
    config: { ...LIVE_MAP.config, layers },
  });
  mock.getDatasets.mockResolvedValue([
    { ...primary.dataset, workspaceId: WORKSPACE_ID },
    virtual,
  ]);
  mock.getColumns.mockResolvedValue([
    ...primary.datasetColumns,
    ...secondary.datasetColumns,
  ]);
  serveDefinitions([
    {
      ...makeDefinition({
        datasetId: virtual.id,
        rawSql: `SELECT * FROM "${missing.dataset.id}"`,
      }),
      workspaceId: WORKSPACE_ID,
    },
  ]);
}

it.each([
  { source: "checked", includeNestedLayer: false, expectedStarts: 1 },
  { source: "nested", includeNestedLayer: true, expectedStarts: 0 },
] as const)(
  "a reader's map is drawn only after every dataset in it has been checked ($source)",
  async ({ includeNestedLayer, expectedStarts }) => {
    _setTouchScreen({ width: 375, height: 812 });
    await mockWithRealMapRendering();
    _setMap(includeNestedLayer);
    const runLayer = vi.spyOn(layerQuery, "runMapLayerQuery");
    const { getDataSql } = mockPointLayerQueries({
      runSpatialQueryMock: mock.runQuery,
      mappableRowCount: 1,
    });
    draftFixtureState.documentJson = {
      ...DataPageDocument.makeEmpty(),
      header: { title: "Meals" },
      blocks: [{ ...MAP, name: "Clinic locations" }],
    };
    await openSavedPage();

    const article = await screen.findByRole("article", { name: "Meals" });
    if (expectedStarts === 1) {
      expect(await within(article).findByRole("region", DRAWING)).toBeVisible();
      await waitFor(() => {
        expect(getDataSql().length).toBeGreaterThanOrEqual(1);
      });
    } else {
      expect(
        await within(article).findByRole("region", { name: "Not available" }),
      ).toBeVisible();
    }
    expect.soft(mock.getMap).toHaveBeenCalledOnce();
    expect.soft(runLayer).toHaveBeenCalledTimes(expectedStarts);
    expect.soft(getDataSql()).toHaveLength(expectedStarts);
    expect(
      screen.queryAllByRole("region", { ...DRAWING, hidden: true }),
    ).toHaveLength(expectedStarts);
  },
);

await vi.hoisted(async () => {
  await import("../reader/blocks/ReaderGadget/__tests__/readerGadget.testMocks");
});
