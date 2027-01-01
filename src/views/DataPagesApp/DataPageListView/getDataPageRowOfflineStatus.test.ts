import { describe, expect, it } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { getDataPageRowOfflineStatus } from "./getDataPageRowOfflineStatus";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";

const dataset = "dataset" as Dataset.Id;
const document = DataPageDocument.makeEmpty();
const status = (config: unknown, localDraft: unknown, localDatasetIds: Dataset.Id[] = []) => {
  return getDataPageRowOfflineStatus({
    dataPage: { config } as DataPage.T,
    localDraft,
    workspaceDatasetIds: [dataset],
    localDatasetIds: new Set(localDatasetIds),
    datasetIdsByMap: new Map(),
  });
};

describe("getDataPageRowOfflineStatus", () => {
  it("recognizes a text draft and refuses an absent or unreadable new draft", () => {
    expect(status({}, undefined, [dataset])).toBe("none");
    expect(status({}, document)).toBe("full");
    expect(status({}, { version: 99 })).toBe("none");
  });
  it("counts old pictures, including nested pictures, but ignores blank addresses", () => {
    expect(status({ children: [{ type: "FigureBlock", props: { src: " https://example.com/a " } }] }, undefined)).toBe("partial");
    expect(status({ children: [{ type: "FigureBlock", props: { src: "  " } }] }, undefined)).toBe("full");
  });
});

it("does not mark a converted page offline when its known draft is absent", () => {
  expect(getDataPageRowOfflineStatus({ dataPage: { config: { old: true } } as DataPage.T, hasDraft: true, localDraft: undefined, workspaceDatasetIds: [], localDatasetIds: new Set(), datasetIdsByMap: new Map() })).toBe("none");
});

it("accounts for each old dataset and map, and pictures do not make missing data available", () => {
  const a = "00000000-0000-4000-8000-000000000001" as Dataset.Id;
  const b = "00000000-0000-4000-8000-000000000002" as Dataset.Id;
  const map = "00000000-0000-4000-8000-000000000003";
  const config = { sql: a, content: [{ type: "Map", props: { id: "map", mapId: map } }] };
  const check = (value: unknown, here: Dataset.Id[]) => getDataPageRowOfflineStatus({ dataPage: { config: value } as DataPage.T, localDraft: undefined, workspaceDatasetIds: [a, b], localDatasetIds: new Set(here), datasetIdsByMap: new Map([[map, [b]]]) });
  expect(check({ sql: `${a} ${b}` }, [a, b])).toBe("full");
  expect(check({ sql: `${a} ${b}` }, [a])).toBe("partial");
  expect(check({ sql: `${a} ${b}` }, [])).toBe("none");
  expect(check(config, [a])).toBe("partial");
  expect(check({ content: config.content }, [b])).toBe("full");
  expect(check({ sql: a, content: [{ type: "FigureBlock", props: { src: "https://example.test" } }] }, [])).toBe("none");
});

it("counts a chart, map and picture in a new page", () => {
  const a = "00000000-0000-4000-8000-000000000001" as Dataset.Id;
  const map = "00000000-0000-4000-8000-000000000003";
  const chart = { id: "chart", type: "gadget", kind: "chart", settings: { query: { sql: `SELECT * FROM "${a}"` }, columns: { keyedBy: "columnName", vizConfig: { vizType: "table" } } } };
  const mapBlock = { id: "map-block", type: "gadget", kind: "map", settings: { mapId: map, view: { type: "saved" }, showLegend: true, isInteractive: true } };
  const picture = { type: "image", id: "image", alt: "", picture: { url: "https://example.test/image" } };
  const check = (blocks: unknown[], here: Dataset.Id[]) => getDataPageRowOfflineStatus({ dataPage: { config: {} } as DataPage.T, localDraft: { ...document, blocks }, workspaceDatasetIds: [a], localDatasetIds: new Set(here), datasetIdsByMap: new Map([[map, [a]]]) });
  expect(check([chart], [])).toBe("partial");
  expect(check([{ type: "row", id: "row", columns: [{ id: "col", width: 1200, blocks: [chart] }] }, { type: "container", id: "box", surface: "card", blocks: [mapBlock] }], [a])).toBe("full");
  expect(check([picture], [])).toBe("partial");
  expect(check([chart, picture], [a])).toBe("partial");
});

it.each(["cover", "logo"] as const)("counts a %s picture but not a blank placeholder", (place) => {
  const withPicture = { ...document, header: { ...document.header, [place]: { picture: { fileId: "file" }, alt: "" } } };
  const blank = { ...document, header: { ...document.header, [place]: { picture: null, alt: "" } } };
  expect(status({}, withPicture)).toBe("partial");
  expect(status({}, blank)).toBe("full");
});
