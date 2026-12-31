/**
 * Tests for the per-type gadget summary hooks. Every client hook is mocked,
 * so each case controls exactly what the lookups return.
 */
import { describe, expect, it } from "vitest";
import { GadgetSummariesTestFixtures } from "./useGadgetSummariesTestFixtures";

const {
  useDataPageSummary,
  useDataPageTileSummary,
  mocks,
  OTHER_WORKSPACE_ID,
  DATA_PAGE_ID,
  UPDATED_LABEL,
  DATA_PAGE,
  _ref,
  _renderSummary,
  _factPairs,
} = GadgetSummariesTestFixtures;

describe("useDataPageSummary", () => {
  it("summarizes a dashboard that the reader can open", () => {
    mocks.useDataPageById.mockReturnValue([DATA_PAGE, false]);
    const summary = _renderSummary(
      useDataPageSummary,
      _ref("data_page", DATA_PAGE_ID),
    );
    expect(summary).toMatchObject({
      status: "available",
      name: "Measles by borough",
      link: {
        to: "/$workspaceSlug/dashboards/preview/$dataPageId",
        params: { workspaceSlug: "nyc-doh", dataPageId: DATA_PAGE_ID },
      },
    });
    expect(_factPairs(summary)).toEqual([
      ["Tiles", "3"],
      ["Audience", "Workspace"],
      ["Updated", UPDATED_LABEL],
    ]);
  });

  it("is loading while the dashboard is fetched", () => {
    mocks.useDataPageById.mockReturnValue([undefined, true]);
    expect(
      _renderSummary(useDataPageSummary, _ref("data_page", DATA_PAGE_ID)),
    ).toEqual({ status: "loading" });
  });

  it("is unavailable for a dashboard in another workspace", () => {
    mocks.useDataPageById.mockReturnValue([
      { ...DATA_PAGE, workspaceId: OTHER_WORKSPACE_ID },
      false,
    ]);
    expect(
      _renderSummary(useDataPageSummary, _ref("data_page", DATA_PAGE_ID)),
    ).toEqual({ status: "unavailable" });
  });

  it("is unavailable when no dashboard row comes back", () => {
    expect(
      _renderSummary(useDataPageSummary, _ref("data_page", DATA_PAGE_ID)),
    ).toEqual({ status: "unavailable" });
  });
});

describe("useDataPageTileSummary", () => {
  it("names a tile after its prompt and links to it on the dashboard", () => {
    mocks.useDataPageById.mockReturnValue([DATA_PAGE, false]);
    const summary = _renderSummary(
      useDataPageTileSummary,
      _ref("data_page_tile", DATA_PAGE_ID, "DataViz-top"),
    );
    expect(summary).toMatchObject({
      status: "available",
      name: "Weekly cases",
      link: {
        to: "/$workspaceSlug/dashboards/preview/$dataPageId",
        params: { workspaceSlug: "nyc-doh", dataPageId: DATA_PAGE_ID },
        search: { tile: "DataViz-top" },
      },
    });
    expect(_factPairs(summary)).toEqual([
      ["Dashboard", "Measles by borough"],
      ["Chart", "Line Chart"],
      ["Updated", UPDATED_LABEL],
    ]);
  });

  it("names a tile without a prompt Untitled chart", () => {
    mocks.useDataPageById.mockReturnValue([DATA_PAGE, false]);
    const summary = _renderSummary(
      useDataPageTileSummary,
      _ref("data_page_tile", DATA_PAGE_ID, "DataViz-nested"),
    );
    expect(summary).toMatchObject({
      status: "available",
      name: "Untitled chart",
      link: { search: { tile: "DataViz-nested" } },
    });
  });

  it("omits the Chart fact for a viz type this build does not know", () => {
    mocks.useDataPageById.mockReturnValue([DATA_PAGE, false]);
    const summary = _renderSummary(
      useDataPageTileSummary,
      _ref("data_page_tile", DATA_PAGE_ID, "DataViz-future"),
    );
    expect(_factPairs(summary)).toEqual([
      ["Dashboard", "Measles by borough"],
      ["Updated", UPDATED_LABEL],
    ]);
  });

  it("shows Plugin chart as the Chart fact of a plugin chart tile", () => {
    mocks.useDataPageById.mockReturnValue([
      {
        ...DATA_PAGE,
        config: {
          content: [
            {
              type: "DataViz",
              props: {
                id: "DataViz-plugin",
                nlQuery: { prompt: "Cases by onset week" },
                vizType: "plugin",
              },
            },
          ],
        },
      },
      false,
    ]);
    const summary = _renderSummary(
      useDataPageTileSummary,
      _ref("data_page_tile", DATA_PAGE_ID, "DataViz-plugin"),
    );
    expect(_factPairs(summary)).toEqual([
      ["Dashboard", "Measles by borough"],
      ["Chart", "Plugin chart"],
      ["Updated", UPDATED_LABEL],
    ]);
  });

  it("is unavailable for a tile of a dashboard in another workspace", () => {
    mocks.useDataPageById.mockReturnValue([
      { ...DATA_PAGE, workspaceId: OTHER_WORKSPACE_ID },
      false,
    ]);
    expect(
      _renderSummary(
        useDataPageTileSummary,
        _ref("data_page_tile", DATA_PAGE_ID, "DataViz-top"),
      ),
    ).toEqual({ status: "unavailable" });
  });

  it("is unavailable when the ref names no tile", () => {
    mocks.useDataPageById.mockReturnValue([DATA_PAGE, false]);
    expect(
      _renderSummary(
        useDataPageTileSummary,
        _ref("data_page_tile", DATA_PAGE_ID, null),
      ),
    ).toEqual({ status: "unavailable" });
  });

  it("is unavailable when the dashboard no longer holds the tile", () => {
    mocks.useDataPageById.mockReturnValue([DATA_PAGE, false]);
    expect(
      _renderSummary(
        useDataPageTileSummary,
        _ref("data_page_tile", DATA_PAGE_ID, "DataViz-gone"),
      ),
    ).toEqual({ status: "unavailable" });
  });
});
