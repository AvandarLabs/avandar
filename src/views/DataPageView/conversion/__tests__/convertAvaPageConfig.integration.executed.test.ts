/** Conversion and storage of complete Puck pages in the dry run's Node runtime. */
import { makeArrayWithLength, prop } from "@avandar/utils";
import { assert, describe, expect, it } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { MAX_BLOCK_DEPTH } from "$/models/DataPage/DataPageDocument/DataPageBlockSchema";
import { GadgetDescriptors } from "$/models/DataPage/gadgets/GadgetDescriptors/GadgetDescriptors";
import { convertAvaPageConfig } from "../convertAvaPageConfig";
import {
  ALL_BLOCKS,
  DATASET_ID,
  makeCard,
  makeChart,
  makeColumns,
  makeConfig,
  makeFilter,
  makeOldPage,
  makeSidebarLayout,
} from "../fixtures/makeAvaPageConfigs";

const FIELDS = { datasets: { [DATASET_ID]: ["county", "month", "cases"] }, caseTypes: {} };
const COUNTY_SQL = `SELECT county FROM "${DATASET_ID}"`;

function _expectStorageRoundTrip(document: DataPageDocument.T): void {
  expect(DataPageDocument.getStorageProblems(document)).toEqual([]);
  const stored: unknown = JSON.parse(JSON.stringify(document));
  const readBack = DataPageDocument.fromJson(stored, {
    isGadgetReadable: (block) => GadgetDescriptors.openBlock(block) !== undefined,
  });
  expect(readBack).toStrictEqual({ status: "ready", document });
}

describe.each(Object.entries(ALL_BLOCKS))("%s", (_type, block) => {
  it("converts, stores and reads back", () => {
    const config = makeConfig({ version: 5, content: [block] });
    const result = convertAvaPageConfig({ config, name: "P", fields: FIELDS });

    assert(result.status === "converted", JSON.stringify(result));
    _expectStorageRoundTrip(result.document);
  });
});

describe("convertAvaPageConfig", () => {
  it.each([undefined, 1, 2, 3, 4, 5])("keeps chart ids on a page of version %s", (version) => {
    const result = convertAvaPageConfig({ config: makeOldPage(version), name: "P", fields: FIELDS });

    assert(result.status === "converted", JSON.stringify(result));
    expect(DataPageDocument.getGadgetBlocks(result.document).map(prop("id"))).toEqual(["top", "nested"]);
    _expectStorageRoundTrip(result.document);
  });

  it("gives the same page every time", () => {
    const options = { config: makeOldPage(3), name: "P", fields: FIELDS };
    const result = convertAvaPageConfig(options);

    assert(result.status === "converted", JSON.stringify(result));
    expect(convertAvaPageConfig(options)).toStrictEqual(result);
  });

  it("gives an empty page a deterministic blank paragraph, header and style", () => {
    const config = makeConfig({
      version: 5, content: [],
      root: { title: "", isSubtitleHidden: true, containerMaxWidth: { unit: "px", value: 700 } },
    });
    const options = { config, name: "Public health", fields: FIELDS };
    const result = convertAvaPageConfig(options);

    assert(result.status === "converted", JSON.stringify(result));
    expect(result.document).toMatchObject({
      header: { title: "Public health", author: "Public Health", date: "2026-02-01" },
      style: { width: "narrow" },
      blocks: [{ type: "paragraph", id: expect.any(String), content: [] }],
    });
    expect(result.document.header).not.toHaveProperty("subtitle");
    expect(result.changes.map(prop("kind"))).toEqual(["header_text_hidden", "width_changed"]);
    expect(convertAvaPageConfig(options)).toStrictEqual(result);
    _expectStorageRoundTrip(result.document);
  });

  it("matches filters to their visible chart and its allocated id in reading order", () => {
    const main = makeChart({
      id: "chart", version: 0, prompt: "Main chart",
      rawSql: `SELECT county, upper(county) AS "County upper" FROM "${DATASET_ID}"`,
      globalFilterSubscription: { mode: "selected", subscribedFilterIds: ["main"] },
      localFilters: [{
        id: "computed", label: "", columnName: "County upper",
        mode: "select_single", optionsRaw: "", defaultValue: "KERN",
      }],
    });
    const sidebar = makeChart({
      id: "chart", version: 0, prompt: "Sidebar chart", rawSql: COUNTY_SQL,
      globalFilterSubscription: { mode: "selected", subscribedFilterIds: ["side"] },
    });
    const config = makeConfig({
      version: 5,
      content: [makeSidebarLayout({
        sidebarPosition: "right",
        sidebar: [makeFilter({ id: "side-control", filterId: "side", defaultValue: "Alpine" }), sidebar],
        main: [makeFilter({ id: "main-control", filterId: "main" }), main],
      })],
    });
    const result = convertAvaPageConfig({ config, name: "P", fields: FIELDS });

    assert(result.status === "converted", JSON.stringify(result));
    expect(result.document.filters).toMatchObject([{ id: "main", defaults: ["Kern"] }]);
    const gadgets = DataPageDocument.getGadgetBlocks(result.document);
    expect(gadgets).toMatchObject([
      {
        id: "chart", name: "Main chart (County upper: KERN)",
        settings: { query: { sql: expect.stringContaining(`"County upper" = 'KERN'`) } },
      },
      {
        id: "chart--2", name: "Sidebar chart", hideName: true,
        ownFilters: [{ id: "side", defaults: ["Alpine"] }],
      },
    ]);
    expect(gadgets[0]).not.toHaveProperty("hideName");
    expect(gadgets[0]).not.toHaveProperty("ownFilters");
    expect(result.changes).toContainEqual({
      blockId: "chart", filterRef: { scope: "local", ownerId: "chart", id: "computed", index: 0 }, kind: "filter_kept_in_query", detail: expect.stringContaining("County upper: KERN"),
    });
    expect(result.changes).toContainEqual({
      kind: "filter_merged", filterRef: { scope: "page", ownerId: "side-control", id: "side" }, filterTargets: [{ datasetId: DATASET_ID, columnName: "county" }], detail: expect.stringContaining("own filter: chart--2."),
    });
    _expectStorageRoundTrip(result.document);
  });

  it("keeps hidden and detached charts and filters out of the document and filter decisions", () => {
    const visible = [
      makeFilter(),
      makeChart({ id: "visible", version: 0, rawSql: COUNTY_SQL }),
    ];
    const hidden = makeCard({
      id: "hidden-card",
      content: [
        {
          type: "Filter",
          props: {
            ...makeFilter({ id: "hidden-filter", label: "Hidden", columnName: "month" }).props,
            defaultValue: ["Kern"],
          },
        },
        makeChart({ id: "hidden-chart", version: 0 }),
      ],
    });
    const detached = makeCard({
      id: "detached-card",
      content: [
        makeFilter({ id: "detached-filter", label: "Detached", columnName: "month" }),
        {
          type: "DataViz",
          props: {
            ...makeChart({ id: "detached-chart", version: 0 }).props,
            globalFilterSubscription: { mode: "selected", subscribedFilterIds: {} },
          },
        },
      ],
    });
    const baseConfig = makeConfig({ version: 5, content: [makeColumns({ col1: visible })] });
    const config = {
      ...makeConfig({ version: 5, content: [makeColumns({ col1: visible, col3: [hidden] })] }),
      zones: { "removed:content": [detached] },
    };
    const base = convertAvaPageConfig({ config: baseConfig, name: "P", fields: FIELDS });
    const result = convertAvaPageConfig({ config, name: "P", fields: FIELDS });

    assert(base.status === "converted", JSON.stringify(base));
    assert(result.status === "converted", JSON.stringify(result));
    expect(result.document).toStrictEqual(base.document);
    expect(result.document.filters).toMatchObject([
      { id: "county", label: "County", defaults: ["Kern"], targets: [{ datasetId: DATASET_ID, columnName: "county" }] },
    ]);
    const hiddenChanges = result.changes.filter(({ kind }) => kind === "block_hidden");
    expect(hiddenChanges.map(prop("blockId"))).toEqual([
      "hidden-card", "hidden-filter", "hidden-chart", "detached-card", "detached-filter", "detached-chart",
    ]);
    expect(result.changes.filter(({ kind }) => kind !== "block_hidden")).toEqual(base.changes);
    _expectStorageRoundTrip(result.document);
  });

  it("reports detached descendants stored in generic slots", () => {
    const sidebar = makeSidebarLayout({
      id: "detached-sidebar",
      sidebarPosition: "right",
      sidebar: [makeFilter({ id: "detached-sidebar-filter" })],
      main: [makeChart({ id: "detached-chart", version: 0 })],
    });
    const baseConfig = makeConfig({
      version: 5,
      content: [makeFilter(), makeChart({ id: "visible", version: 0, rawSql: COUNTY_SQL })],
    });
    const config = {
      ...baseConfig,
      zones: {
        "removed:content": [{
          type: "RemovedLayout",
          props: {
            id: "removed-layout",
            content: [{
              ...sidebar,
              props: {
                obsoleteSlot: [makeFilter({ id: "obsolete-slot-filter" })],
                ...sidebar.props,
              },
            }],
            footer: [makeFilter({ id: "detached-footer-filter" })],
          },
        }],
      },
    };
    const base = convertAvaPageConfig({ config: baseConfig, name: "P", fields: FIELDS });
    const result = convertAvaPageConfig({ config, name: "P", fields: FIELDS });

    assert(base.status === "converted", JSON.stringify(base));
    assert(result.status === "converted", JSON.stringify(result));
    expect(result.document).toStrictEqual(base.document);
    expect(result.changes.filter(({ kind }) => kind === "block_hidden").map(prop("blockId"))).toEqual([
      "removed-layout",
      "detached-sidebar",
      "detached-chart",
      "detached-sidebar-filter",
      "obsolete-slot-filter",
      "detached-footer-filter",
    ]);
    expect(result.changes.filter(({ kind }) => kind !== "block_hidden")).toEqual(base.changes);
  });

  it("explains an unreadable legacy page", () => {
    const config = makeConfig({ version: 6, content: [] });

    expect(convertAvaPageConfig({ config, name: "P", fields: FIELDS })).toEqual({
      status: "failed", reason: "unreadable_config", detail: expect.stringContaining("Schema version 6"),
    });
  });

  it.each([
    { subscribedFilterIds: {} },
    { subscribedFilterIds: "county-extra" },
    { subscribedFilterIds: undefined },
    { subscribedFilterIds: [123] },
  ])(
    "rejects a selected filter subscription with invalid saved ids $subscribedFilterIds",
    ({ subscribedFilterIds }) => {
      const chart = makeChart({ id: "affected-chart", rawSql: COUNTY_SQL, version: 0 });
      const config = makeConfig({
        version: 5,
        content: [
          makeFilter(),
          {
            ...chart,
            props: {
              ...chart.props,
              globalFilterSubscription: { mode: "selected", subscribedFilterIds },
            },
          },
        ],
      });

      expect(convertAvaPageConfig({ config, name: "P", fields: FIELDS })).toEqual({
        status: "failed",
        reason: "unreadable_config",
        detail: expect.stringMatching(/affected-chart.*globalFilterSubscription\.subscribedFilterIds/),
      });
    },
  );

  it.each([
    { key: "mode", value: "unexpected" },
    { key: "optionsRaw", value: ["Kern", "Alpine"] },
    { key: "defaultValue", value: ["Kern"] },
  ])("rejects malformed visible page filter $key", ({ key, value }) => {
    const filter = makeFilter({ id: "affected-control" });
    const config = makeConfig({
      version: 5,
      content: [
        { ...filter, props: { ...filter.props, [key]: value } },
        makeChart({ rawSql: COUNTY_SQL, version: 0 }),
      ],
    });

    expect(convertAvaPageConfig({ config, name: "P", fields: FIELDS })).toEqual({
      status: "failed",
      reason: "unreadable_config",
      detail: expect.stringContaining(`"affected-control" has invalid filter settings at ${key}`),
    });
  });

  it.each([
    { props: { localFilters: {} }, path: "localFilters" },
    {
      props: {
        localFilters: [{
          id: "local", columnId: "month-id", mode: "select_single", defaultValue: true,
        }],
      },
      path: "localFilters.0.defaultValue",
    },
    {
      props: {
        globalFilterTargets: { county: { kind: "columnId", authoringColumnName: "county" } },
      },
      path: "globalFilterTargets.county.columnId",
    },
  ])("rejects a malformed chart's $path", ({ props, path }) => {
    const chart = makeChart({ id: "affected-chart", rawSql: COUNTY_SQL });
    const config = makeConfig({
      version: 5,
      content: [makeFilter(), { ...chart, props: { ...chart.props, ...props } }],
    });

    expect(convertAvaPageConfig({ config, name: "P", fields: FIELDS })).toEqual({
      status: "failed",
      reason: "unreadable_config",
      detail: expect.stringContaining(`"affected-chart" has invalid filter settings at ${path}`),
    });
  });

  it("rejects a name-only local filter on an id-bound chart", () => {
    const chart = makeChart({
      localFilters: [{
        id: "local", label: "", columnName: "month",
        mode: "contains", optionsRaw: "", defaultValue: "2026-02",
      }],
    });
    const config = makeConfig({ version: 5, content: [chart] });

    expect(convertAvaPageConfig({ config, name: "P", fields: FIELDS })).toEqual({
      status: "failed",
      reason: "unreadable_config",
      detail: expect.stringContaining('"chart" has invalid filter settings at localFilters.0.columnId'),
    });
  });

  it.each([
    {
      version: 0 as const,
      binding: { columnName: "month" },
      unconfigured: { columnName: "" },
      defaultValue: "2026-02",
    },
    {
      version: 1 as const,
      binding: { columnId: "month-id" },
      unconfigured: { columnId: "" },
      defaultValue: "",
    },
  ])("preserves local filters and unconfigured targets on a version $version chart", ({
    version, binding, unconfigured, defaultValue,
  }) => {
    const local = { label: "", mode: "contains", optionsRaw: "" };
    const chart = makeChart({
      version,
      localFilters: [
        { ...local, ...binding, id: "local", defaultValue },
        { ...local, ...unconfigured, id: "unconfigured", defaultValue: "" },
      ],
    });
    const config = makeConfig({ version: 5, content: [chart] });
    const result = convertAvaPageConfig({ config, name: "P", fields: FIELDS });

    assert(result.status === "converted", JSON.stringify(result));
    expect(DataPageDocument.getGadgetBlocks(result.document)[0]?.ownFilters).toEqual([
      {
        id: "local", label: "month", mode: "contains", default: defaultValue,
        targets: [{ datasetId: DATASET_ID, columnName: "month" }],
      },
    ]);
    expect(result.changes).toContainEqual({
      blockId: "chart", filterRef: { scope: "local", ownerId: "chart", id: "unconfigured", index: 1 }, kind: "filter_removed", detail: expect.any(String),
    });
  });

  it("fails when the converted page is too deeply nested to open", () => {
    const deepCard = makeArrayWithLength(MAX_BLOCK_DEPTH).reduce(
      (child, index) => makeCard({ id: `card-${index}`, content: [child] }),
      makeCard(),
    );
    const config = makeConfig({ version: 5, content: [deepCard] });

    expect(convertAvaPageConfig({ config, name: "P", fields: FIELDS })).toEqual({
      status: "failed", reason: "invalid_result", detail: expect.stringContaining("nested too deeply"),
    });
  });
});
