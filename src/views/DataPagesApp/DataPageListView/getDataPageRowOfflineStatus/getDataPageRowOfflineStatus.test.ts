import { describe, expect, it } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { getDataPageRowOfflineStatus } from "./getDataPageRowOfflineStatus";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";

const dataset = "dataset" as Dataset.Id;
const document = DataPageDocument.makeEmpty();
const status = ({
  config,
  localDraft,
  localDatasetIds = [],
}: Readonly<{
  config: unknown;
  localDraft: unknown;
  localDatasetIds?: Dataset.Id[];
}>) => {
  return getDataPageRowOfflineStatus({
    dataPage: createPartialDoubleForTest<DataPage.T>({ config }),
    localDraft,
    workspaceDatasetIds: [dataset],
    localDatasetIds: new Set(localDatasetIds),
    datasetIdsByMap: new Map(),
  });
};

describe("getDataPageRowOfflineStatus", () => {
  it("recognizes a text draft and refuses an absent or unreadable new draft", () => {
    expect(
      status({ config: {}, localDraft: undefined, localDatasetIds: [dataset] }),
    ).toBe("none");
    expect(status({ config: {}, localDraft: document })).toBe("full");
    expect(status({ config: {}, localDraft: { version: 99 } })).toBe("none");
  });
  it("counts old pictures, including nested pictures, but ignores blank addresses", () => {
    expect(
      status({
        config: {
          children: [
            { type: "FigureBlock", props: { src: " https://example.com/a " } },
          ],
        },
        localDraft: undefined,
      }),
    ).toBe("partial");
    expect(
      status({
        config: { children: [{ type: "FigureBlock", props: { src: "  " } }] },
        localDraft: undefined,
      }),
    ).toBe("full");
  });
});

it("does not mark a converted page offline when its known draft is absent", () => {
  expect(
    getDataPageRowOfflineStatus({
      dataPage: createPartialDoubleForTest<DataPage.T>({
        config: { old: true },
      }),
      hasDraft: true,
      localDraft: undefined,
      workspaceDatasetIds: [],
      localDatasetIds: new Set(),
      datasetIdsByMap: new Map(),
    }),
  ).toBe("none");
});

it("accounts for each old dataset and map, and pictures do not make missing data available", () => {
  const a = "00000000-0000-4000-8000-000000000001" as Dataset.Id;
  const b = "00000000-0000-4000-8000-000000000002" as Dataset.Id;
  const map = "00000000-0000-4000-8000-000000000003" as AvaMap.Id;
  const config = {
    sql: a,
    content: [{ type: "Map", props: { id: "map", mapId: map } }],
  };
  const check = ({
    value,
    here,
  }: Readonly<{ value: unknown; here: Dataset.Id[] }>) => {
    return getDataPageRowOfflineStatus({
      dataPage: createPartialDoubleForTest<DataPage.T>({ config: value }),
      localDraft: undefined,
      workspaceDatasetIds: [a, b],
      localDatasetIds: new Set(here),
      datasetIdsByMap: new Map([[map, [b]]]),
    });
  };
  expect(check({ value: { sql: `${a} ${b}` }, here: [a, b] })).toBe("full");
  expect(check({ value: { sql: `${a} ${b}` }, here: [a] })).toBe("partial");
  expect(check({ value: { sql: `${a} ${b}` }, here: [] })).toBe("none");
  expect(check({ value: config, here: [a] })).toBe("partial");
  expect(check({ value: { content: config.content }, here: [b] })).toBe("full");
  expect(
    check({
      value: {
        sql: a,
        content: [
          { type: "FigureBlock", props: { src: "https://example.test" } },
        ],
      },
      here: [],
    }),
  ).toBe("none");
});

it("counts a chart, map and picture in a new page", () => {
  const a = "00000000-0000-4000-8000-000000000001" as Dataset.Id;
  const map = "00000000-0000-4000-8000-000000000003" as AvaMap.Id;
  const chart = {
    id: "chart",
    type: "gadget",
    kind: "chart",
    settings: {
      query: { sql: `SELECT * FROM "${a}"` },
      columns: { keyedBy: "columnName", vizConfig: { vizType: "table" } },
    },
  };
  const mapBlock = {
    id: "map-block",
    type: "gadget",
    kind: "map",
    settings: {
      mapId: map,
      view: { type: "saved" },
      showLegend: true,
      isInteractive: true,
    },
  };
  const picture = {
    type: "image",
    id: "image",
    alt: "",
    picture: { url: "https://example.test/image" },
  };
  const check = ({
    blocks,
    here,
  }: Readonly<{ blocks: unknown[]; here: Dataset.Id[] }>) => {
    return getDataPageRowOfflineStatus({
      dataPage: createPartialDoubleForTest<DataPage.T>({ config: {} }),
      localDraft: { ...document, blocks },
      workspaceDatasetIds: [a],
      localDatasetIds: new Set(here),
      datasetIdsByMap: new Map([[map, [a]]]),
    });
  };
  expect(check({ blocks: [chart], here: [] })).toBe("partial");
  expect(
    check({
      blocks: [
        {
          type: "row",
          id: "row",
          columns: [{ id: "col", width: 1200, blocks: [chart] }],
        },
        { type: "container", id: "box", surface: "card", blocks: [mapBlock] },
      ],
      here: [a],
    }),
  ).toBe("full");
  expect(check({ blocks: [picture], here: [] })).toBe("partial");
  expect(check({ blocks: [chart, picture], here: [a] })).toBe("partial");
});

it.each(["cover", "logo"] as const)(
  "counts a %s picture but not a blank placeholder",
  (place) => {
    const withPicture = {
      ...document,
      header: {
        ...document.header,
        [place]: { picture: { fileId: "file" }, alt: "" },
      },
    };
    const blank = {
      ...document,
      header: { ...document.header, [place]: { picture: null, alt: "" } },
    };
    expect(status({ config: {}, localDraft: withPicture })).toBe("partial");
    expect(status({ config: {}, localDraft: blank })).toBe("full");
  },
);
