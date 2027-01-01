/** Conversion and storage of saved Puck pages in Node. */
import { makeArrayWithLength } from "@avandar/utils";
import { assert, describe, expect, it } from "vitest";
import { MAX_BLOCK_DEPTH } from "$/models/DataPage/DataPageDocument/DataPageBlockSchema";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { makeConversionResultFromAvaPageConfig } from "../makeConversionResultFromAvaPageConfig";
import {
  DATASET_ID,
  makeCard,
  makeChart,
  makeConfig,
  makeFilter,
} from "./makeAvaPageConfigs";

const FIELDS = {
  datasets: { [DATASET_ID]: ["county", "month", "cases"] },
  caseTypes: {},
};
const COUNTY_SQL = `SELECT county FROM "${DATASET_ID}"`;

describe("makeConversionResultFromAvaPageConfig", () => {
  it("explains an unreadable legacy page", () => {
    const config = makeConfig({ version: 6, content: [] });

    expect(
      makeConversionResultFromAvaPageConfig({
        config,
        name: "P",
        fields: FIELDS,
      }),
    ).toEqual({
      status: "failed",
      reason: "unreadable_config",
      detail: expect.stringContaining("Schema version 6"),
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
      const chart = makeChart({
        id: "affected-chart",
        rawSql: COUNTY_SQL,
        version: 0,
      });
      const config = makeConfig({
        version: 5,
        content: [
          makeFilter(),
          {
            ...chart,
            props: {
              ...chart.props,
              globalFilterSubscription: {
                mode: "selected",
                subscribedFilterIds,
              },
            },
          },
        ],
      });

      expect(
        makeConversionResultFromAvaPageConfig({
          config,
          name: "P",
          fields: FIELDS,
        }),
      ).toEqual({
        status: "failed",
        reason: "unreadable_config",
        detail: expect.stringMatching(
          /affected-chart.*globalFilterSubscription\.subscribedFilterIds/,
        ),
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

    expect(
      makeConversionResultFromAvaPageConfig({
        config,
        name: "P",
        fields: FIELDS,
      }),
    ).toEqual({
      status: "failed",
      reason: "unreadable_config",
      detail: expect.stringContaining(
        `"affected-control" has invalid filter settings at ${key}`,
      ),
    });
  });

  it.each([
    { props: { localFilters: {} }, path: "localFilters" },
    {
      props: {
        localFilters: [
          {
            id: "local",
            columnId: "month-id",
            mode: "select_single",
            defaultValue: true,
          },
        ],
      },
      path: "localFilters.0.defaultValue",
    },
    {
      props: {
        globalFilterTargets: {
          county: { kind: "columnId", authoringColumnName: "county" },
        },
      },
      path: "globalFilterTargets.county.columnId",
    },
  ])("rejects a malformed chart's $path", ({ props, path }) => {
    const chart = makeChart({ id: "affected-chart", rawSql: COUNTY_SQL });
    const config = makeConfig({
      version: 5,
      content: [
        makeFilter(),
        { ...chart, props: { ...chart.props, ...props } },
      ],
    });

    expect(
      makeConversionResultFromAvaPageConfig({
        config,
        name: "P",
        fields: FIELDS,
      }),
    ).toEqual({
      status: "failed",
      reason: "unreadable_config",
      detail: expect.stringContaining(
        `"affected-chart" has invalid filter settings at ${path}`,
      ),
    });
  });

  it("rejects a name-only local filter on an id-bound chart", () => {
    const chart = makeChart({
      localFilters: [
        {
          id: "local",
          label: "",
          columnName: "month",
          mode: "contains",
          optionsRaw: "",
          defaultValue: "2026-02",
        },
      ],
    });
    const config = makeConfig({ version: 5, content: [chart] });

    expect(
      makeConversionResultFromAvaPageConfig({
        config,
        name: "P",
        fields: FIELDS,
      }),
    ).toEqual({
      status: "failed",
      reason: "unreadable_config",
      detail: expect.stringContaining(
        '"chart" has invalid filter settings at localFilters.0.columnId',
      ),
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
  ])(
    "preserves local filters and unconfigured targets on a version $version chart",
    ({ version, binding, unconfigured, defaultValue }) => {
      const local = { label: "", mode: "contains", optionsRaw: "" };
      const chart = makeChart({
        version,
        localFilters: [
          { ...local, ...binding, id: "local", defaultValue },
          { ...local, ...unconfigured, id: "unconfigured", defaultValue: "" },
        ],
      });
      const config = makeConfig({ version: 5, content: [chart] });
      const result = makeConversionResultFromAvaPageConfig({
        config,
        name: "P",
        fields: FIELDS,
      });

      assert(result.status === "converted", JSON.stringify(result));
      expect(
        DataPageDocument.getGadgetBlocks(result.document)[0]?.ownFilters,
      ).toEqual([
        {
          id: "local",
          label: "month",
          mode: "contains",
          default: defaultValue,
          targets: [{ datasetId: DATASET_ID, columnName: "month" }],
        },
      ]);
      expect(result.changes).toContainEqual({
        blockId: "chart",
        filterRef: {
          scope: "local",
          ownerId: "chart",
          id: "unconfigured",
          index: 1,
        },
        kind: "filter_removed",
        detail: expect.any(String),
      });
    },
  );

  it("fails when the converted page is too deeply nested to open", () => {
    const deepCard = makeArrayWithLength(MAX_BLOCK_DEPTH).reduce(
      (child, index) => {
        return makeCard({ id: `card-${index}`, content: [child] });
      },
      makeCard(),
    );
    const config = makeConfig({ version: 5, content: [deepCard] });

    expect(
      makeConversionResultFromAvaPageConfig({
        config,
        name: "P",
        fields: FIELDS,
      }),
    ).toEqual({
      status: "failed",
      reason: "invalid_result",
      detail: expect.stringContaining("nested too deeply"),
    });
  });
});
