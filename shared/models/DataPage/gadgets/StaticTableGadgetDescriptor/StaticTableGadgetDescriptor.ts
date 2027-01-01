import { z } from "zod";
import { defineGadgetDescriptor } from "$/models/DataPage/gadgets/defineGadgetDescriptor/defineGadgetDescriptor.ts";

const Schema = z.strictObject({
  rows: z.array(z.array(z.string())),
  hasHeaderRow: z.boolean(),
});
/** The cells and header choice saved for a typed table. */
export type StaticTableGadgetSettings = z.infer<typeof Schema>;
/** Opens typed tables for readers and publishing. */
export const StaticTableGadgetDescriptor =
  defineGadgetDescriptor<StaticTableGadgetSettings>({
    kind: "static_table",
    settingsSchema: Schema,
    isReady: ({ rows }) => rows.length > 0,
    getLoadRequest: () => ({ type: "none" }),
    getSources: () => ({ datasetIds: [], caseTypeIds: [], mapIds: [] }),
    getFilterFields: () => [],
    getSelectFields: () => [],
    getPublishNeeds: () => ({
      type: "data",
      datasets: [],
      mapIds: [],
      caseTypes: [],
    }),
    toPublished: (settings) => settings,
  });
