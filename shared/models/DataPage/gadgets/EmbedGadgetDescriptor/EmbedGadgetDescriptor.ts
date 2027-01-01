import { z } from "zod";
import { defineGadgetDescriptor } from "$/models/DataPage/gadgets/defineGadgetDescriptor/defineGadgetDescriptor.ts";

const Schema = z.strictObject({ url: z.string() });
/** The address saved for an embedded block. */
export type EmbedGadgetSettings = z.infer<typeof Schema>;
/** Checks whether an embedded address is safe to display in a frame. */
export function isWebAddress(url: string): boolean {
  try {
    return ["http:", "https:"].includes(new URL(url).protocol);
  } catch {
    return false;
  }
}
/** Opens embedded blocks for readers and publishing. */
export const EmbedGadgetDescriptor =
  defineGadgetDescriptor<EmbedGadgetSettings>({
    kind: "embed",
    settingsSchema: Schema,
    isReady: ({ url }) => {
      return isWebAddress(url);
    },
    getLoadRequest: () => {
      return { type: "none" };
    },
    getSources: () => {
      return { datasetIds: [], caseTypeIds: [], mapIds: [] };
    },
    getFilterFields: () => {
      return [];
    },
    getSelectFields: () => {
      return [];
    },
    getPublishNeeds: () => {
      return {
        type: "data",
        datasets: [],
        mapIds: [],
        caseTypes: [],
      };
    },
    toPublished: (settings) => {
      return settings;
    },
  });
