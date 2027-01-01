/** Checks how conversion reports compare each chart's saved query. */
import { assert, expect, it } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { compareWithOldReaders } from "../compareWithOldReaders";
import { makeConversionResultFromAvaPageConfig } from "../makeConversionResultFromAvaPageConfig";
import {
  DATASET_ID,
  makeChart,
  makeColumns,
  makeConfig,
  makeFilter,
} from "./makeAvaPageConfigs";

const RIGHT_DATASET_ID = "00000000-0000-4000-8000-000000000002";
const LEFT_SQL = `SELECT county FROM "${DATASET_ID}"`;
const RIGHT_SQL = `SELECT county FROM "${RIGHT_DATASET_ID}"`;
const COLUMN_FIELDS = {
  datasets: { [DATASET_ID]: ["county"], [RIGHT_DATASET_ID]: ["county"] },
  caseTypes: {},
};

it.for([undefined, 1, 2, 3, 4, 5])(
  "compares each chart query to its own column on a version %s page",
  (version) => {
    const makeColumnChart = ({
      id,
      rawSql,
    }: Readonly<{ id: string; rawSql: string }>) => {
      return version === undefined
        ? { type: "DataViz", props: { id, prompt: "County", sql: rawSql } }
        : makeChart({ id, version: 0, rawSql });
    };
    const config = makeConfig({
      version,
      content: [
        makeColumns({
          col1: [makeColumnChart({ id: "z-left", rawSql: LEFT_SQL })],
          col2: [makeColumnChart({ id: "a-right", rawSql: RIGHT_SQL })],
        }),
      ],
    });
    const fields = COLUMN_FIELDS;
    const result = makeConversionResultFromAvaPageConfig({
      config,
      name: "Page",
      fields,
    });
    assert(result.status === "converted");
    expect(compareWithOldReaders({ config, ...result, fields })).toEqual([]);

    const exchanged = DataPageDocument.mapBlocks(result.document, (block) => {
      return block.type === "gadget" && block.kind === "chart"
        ? {
            ...block,
            settings: {
              query: { sql: block.id === "z-left" ? RIGHT_SQL : LEFT_SQL },
            },
          }
        : block;
    });
    expect(
      compareWithOldReaders({
        config,
        ...result,
        fields,
        document: exchanged,
      }),
    ).toEqual([
      `Missing dataset ${DATASET_ID} in chart z-left`,
      `Unexpected dataset ${RIGHT_DATASET_ID} in chart z-left`,
      `Missing dataset ${RIGHT_DATASET_ID} in chart a-right`,
      `Unexpected dataset ${DATASET_ID} in chart a-right`,
    ]);
  },
);

it("compares local filters against their own chart's dataset", () => {
  const localFilters = [
    {
      id: "local-county",
      columnName: "county",
      label: "County",
      mode: "select_single",
      defaultValue: "",
    },
  ];
  const config = makeConfig({
    version: 4,
    content: [
      makeColumns({
        col1: [
          makeChart({ id: "left", version: 0, rawSql: LEFT_SQL, localFilters }),
        ],
        col2: [
          makeChart({
            id: "right",
            version: 0,
            rawSql: RIGHT_SQL,
            localFilters,
          }),
        ],
      }),
    ],
  });
  const fields = COLUMN_FIELDS;
  const result = makeConversionResultFromAvaPageConfig({
    config,
    name: "Page",
    fields,
  });
  assert(result.status === "converted");
  expect(compareWithOldReaders({ config, ...result, fields })).toEqual([]);

  const wrongTarget = DataPageDocument.mapBlocks(result.document, (block) => {
    return block.type === "gadget" && block.id === "right"
      ? {
          ...block,
          ownFilters: block.ownFilters?.map((filter) => {
            return {
              ...filter,
              targets: [{ datasetId: DATASET_ID, columnName: "county" }],
            };
          }),
        }
      : block;
  });
  expect(
    compareWithOldReaders({ config, ...result, fields, document: wrongTarget }),
  ).toEqual(["Missing filter field county (local local-county on right)"]);
});

it("keeps visible chart occurrences distinct from a detached chart with the same ID", () => {
  const detachedDataset = "00000000-0000-4000-8000-000000000003";
  const { root, content } = makeConfig({
    version: 4,
    content: [
      makeColumns({
        col1: [makeChart({ id: "shared", version: 0, rawSql: LEFT_SQL })],
        col2: [makeChart({ id: "shared", version: 0, rawSql: RIGHT_SQL })],
      }),
    ],
  });
  const config = {
    root,
    zones: {
      detached: [
        makeChart({
          id: "shared",
          version: 0,
          rawSql: `SELECT county FROM "${detachedDataset}"`,
        }),
      ],
    },
    content,
  };
  const fields = {
    ...COLUMN_FIELDS,
    datasets: { ...COLUMN_FIELDS.datasets, [detachedDataset]: ["county"] },
  };
  const result = makeConversionResultFromAvaPageConfig({
    config,
    name: "Page",
    fields,
  });
  assert(result.status === "converted");
  expect(compareWithOldReaders({ config, ...result, fields })).toEqual([]);

  const document = DataPageDocument.filterBlocks(result.document, (block) => {
    return block.type !== "gadget" || block.id !== "shared";
  });
  expect(
    compareWithOldReaders({ config, ...result, fields, document }),
  ).toEqual([
    "Missing chart shared",
    `Missing dataset ${DATASET_ID} in chart shared`,
  ]);
});

it.for(["content first", "zones first"])(
  "pairs visible chart queries and filter fields with $0",
  (order) => {
    const detachedDataset = "00000000-0000-4000-8000-000000000002";
    const visible = makeChart({
      id: "visible",
      version: 0,
      vizType: "table",
      vizConfig: { vizType: "table" },
      rawSql: `SELECT county, cases FROM "${DATASET_ID}"`,
      localFilters: [
        {
          id: "own",
          label: "Cases",
          columnName: "cases",
          mode: "select_single",
          defaultValue: "",
          optionsRaw: "",
        },
      ],
    });
    const detached = makeChart({
      id: "detached",
      version: 0,
      rawSql: `SELECT beds FROM "${detachedDataset}"`,
    });
    const { root, content } = makeConfig({
      version: 5,
      content: [makeFilter(), visible],
    });
    const zones = { detached: [detached] };
    const config =
      order === "content first"
        ? { root, content, zones }
        : { root, zones, content };
    const fields = {
      datasets: {
        [DATASET_ID]: ["county", "cases"],
        [detachedDataset]: ["beds"],
      },
      caseTypes: {},
    };
    const result = makeConversionResultFromAvaPageConfig({
      config,
      name: "Page",
      fields,
    });
    assert(result.status === "converted");
    expect(compareWithOldReaders({ config, ...result, fields })).toEqual([]);

    const wrongQuery = DataPageDocument.mapBlocks(result.document, (block) => {
      return block.type === "gadget" && block.id === "visible"
        ? {
            ...block,
            settings: {
              query: { sql: `SELECT beds FROM "${detachedDataset}"` },
              columns: {
                keyedBy: "columnName",
                vizConfig: { vizType: "table" },
              },
            },
          }
        : block;
    });
    expect(
      compareWithOldReaders({
        config,
        ...result,
        fields,
        document: wrongQuery,
      }),
    ).toEqual([
      `Missing dataset ${DATASET_ID} in chart visible`,
      `Unexpected dataset ${detachedDataset} in chart visible`,
    ]);

    const wrongField = DataPageDocument.mapBlocks(result.document, (block) => {
      return block.type === "gadget" && block.id === "visible"
        ? {
            ...block,
            ownFilters: block.ownFilters?.map((filter) => {
              return {
                ...filter,
                targets: [{ datasetId: DATASET_ID, columnName: "county" }],
              };
            }),
          }
        : block;
    });
    expect(
      compareWithOldReaders({
        config,
        ...result,
        fields,
        document: wrongField,
      }),
    ).toEqual(["Missing filter field cases (local own on visible)"]);
  },
);

it.for([
  { version: 0, rawSql: "" },
  { version: 0, rawSql: "  " },
  { version: 0, rawSql: undefined },
  { version: 1, rawSql: "" },
  { version: 1, rawSql: "  " },
  { version: 1, rawSql: undefined },
] as const)(
  "accepts a matched version $version chart with no SQL ($rawSql)",
  ({ version, rawSql }) => {
    const chart = makeChart({
      version,
      vizType: "table",
      vizConfig: { vizType: "table" },
      columnBindings: {
        version: 1,
        scopeKey: "chart",
        sqlKey: "",
        columns: [],
      },
    });
    const config = makeConfig({
      version: 5,
      content: [
        {
          ...chart,
          props: {
            ...chart.props,
            nlQuery: {
              prompt: "Unfinished chart",
              generations: [],
              ...(rawSql === undefined ? {} : { rawSql }),
            },
          },
        },
      ],
    });
    const fields = { datasets: {}, caseTypes: {} };
    const result = makeConversionResultFromAvaPageConfig({
      config,
      name: "Page",
      fields,
    });
    assert(result.status === "converted");

    expect(compareWithOldReaders({ config, ...result, fields })).toEqual([]);
  },
);

it.for([
  ["", "SELECT 1", "Chart chart query was not compared: no readable query"],
  [
    "SELECT 1",
    "",
    "Converted chart chart query was not compared: no readable query",
  ],
] as const)(
  "reports a one-sided query addition or loss for a matched chart",
  ([before, after, expected]) => {
    const fields = { datasets: {}, caseTypes: {} };
    const config = makeConfig({
      version: 5,
      content: [makeChart({ version: 0, rawSql: before })],
    });
    const result = makeConversionResultFromAvaPageConfig({
      config,
      name: "Page",
      fields,
    });
    assert(result.status === "converted");
    const document = DataPageDocument.mapBlocks(result.document, (block) => {
      return block.type === "gadget" && block.id === "chart"
        ? {
            ...block,
            settings: {
              query: { sql: after },
              columns: {
                keyedBy: "columnName",
                vizConfig: { vizType: "table" },
              },
            },
          }
        : block;
    });
    expect(
      compareWithOldReaders({ config, ...result, document, fields }),
    ).toEqual([expected]);
  },
);
