import { describe, expect, it } from "vitest";
import { z } from "zod";
import { defineGadgetDescriptor } from "$/models/DataPage/gadgets/defineGadgetDescriptor/defineGadgetDescriptor.ts";

const Descriptor = defineGadgetDescriptor<{
  datasetId: string;
  secret?: string;
}>({
  kind: "example",
  settingsSchema: z.strictObject({
    datasetId: z.string(),
    secret: z.string().optional(),
  }),
  isReady: (settings) => {
    return settings.datasetId !== "";
  },
  getLoadRequest: () => {
    return { type: "unsupported" };
  },
  getSources: ({ datasetId }) => {
    return { datasetIds: [datasetId], caseTypeIds: [], mapIds: [] };
  },
  getFilterFields: ({ datasetId }, fields) => {
    return (fields.datasets[datasetId] ?? []).map((columnName) => {
      return { datasetId, columnName };
    });
  },
  getSelectFields: () => {
    return [];
  },
  getPublishNeeds: ({ datasetId }) => {
    return {
      type: "data",
      datasets: [{ datasetId, columns: "all" }],
      mapIds: [],
      caseTypes: [],
    };
  },
  toPublished: ({ datasetId }) => {
    return { datasetId };
  },
});

describe("defineGadgetDescriptor", () => {
  it("opens settings that fit and answers from them", () => {
    const opened = Descriptor.open({ datasetId: "d1", secret: "s" });
    expect(opened?.isReady).toBe(true);
    expect(opened?.loadRequest).toEqual({ type: "unsupported" });
    expect(
      opened?.getFilterFields({ datasets: { d1: ["county"] }, caseTypes: {} }),
    ).toEqual([{ datasetId: "d1", columnName: "county" }]);
    expect(opened?.toPublished()).toEqual({ datasetId: "d1" });
  });

  it("does not open settings from a newer version", () => {
    expect(Descriptor.open({ datasetId: "d1", newField: 1 })).toBeUndefined();
  });
});
