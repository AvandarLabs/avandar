/** Opens settings-only blocks for reading and publishing. */
import { expect, it } from "vitest";
import { GadgetDescriptors } from "$/models/DataPage/gadgets/GadgetDescriptors/GadgetDescriptors.ts";

it.each([
  ["embed", { url: "" }, false],
  ["embed", { url: "javascript:alert(1)" }, false],
  ["embed", { url: "https://example.org/chart" }, true],
  ["static_table", { rows: [], hasHeaderRow: true }, false],
  ["static_table", { rows: [["County"], ["Kern"]], hasHeaderRow: true }, true],
])("opens %s settings %j", (kind, settings, isReady) => {
  const opened = GadgetDescriptors.openBlock({ kind, settings });
  const fields = { datasets: {}, caseTypes: {} };
  expect(opened).toMatchObject({
    isReady,
    loadRequest: { type: "none" },
    sources: { datasetIds: [], caseTypeIds: [], mapIds: [] },
    selectFields: [],
  });
  expect(opened?.getFilterFields(fields)).toEqual([]);
  expect(opened?.getPublishNeeds(fields)).toEqual({
    type: "data",
    datasets: [],
    mapIds: [],
    caseTypes: [],
  });
});
