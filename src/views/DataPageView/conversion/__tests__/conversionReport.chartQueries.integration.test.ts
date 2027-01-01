/** Checks how conversion reports compare each chart's saved query. */
import { assert, expect, it } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { compareWithOldReaders } from "../compareWithOldReaders";
import { convertAvaPageConfig } from "../convertAvaPageConfig";
import {
  DATASET_ID,
  makeChart,
  makeConfig,
  makeFilter,
} from "../fixtures/makeAvaPageConfigs";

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
    const result = convertAvaPageConfig({ config, name: "Page", fields });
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
    const result = convertAvaPageConfig({ config, name: "Page", fields });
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
    const result = convertAvaPageConfig({ config, name: "Page", fields });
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
