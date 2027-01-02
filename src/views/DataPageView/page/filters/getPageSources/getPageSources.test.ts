/** The filter bars see the sources of the blocks they describe. */

import { expect, it } from "vitest";
import { getPageSources } from "./getPageSources";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";

it("lists a source once for each block that reads it", () => {
  const datasetId = "00000000-0000-4000-8000-000000000001";
  const mapId = "00000000-0000-4000-8000-000000000002";
  const number: DataPageDocument.GadgetBlock = {
    id: "total",
    type: "gadget",
    kind: "number",
    settings: { query: { sql: `SELECT count(*) FROM "${datasetId}"` } },
  };
  const map: DataPageDocument.GadgetBlock = {
    id: "map",
    type: "gadget",
    kind: "map",
    settings: {
      mapId,
      view: { type: "saved" },
      showLegend: true,
      isInteractive: true,
    },
  };

  expect(
    getPageSources([
      number,
      { ...number, id: "other-total" },
      map,
      { ...map, id: "other-map" },
    ]),
  ).toEqual({
    datasetIds: [datasetId, datasetId],
    caseTypeIds: [],
    mapIds: [mapId, mapId],
  });
});
