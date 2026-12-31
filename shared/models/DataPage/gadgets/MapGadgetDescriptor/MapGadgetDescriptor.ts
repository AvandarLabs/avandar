import { z } from "zod";
import { defineGadgetDescriptor } from "$/models/DataPage/gadgets/defineGadgetDescriptor/defineGadgetDescriptor.ts";

const Schema = z.strictObject({
  mapId: z.uuid().optional(),
  view: z.discriminatedUnion("type", [
    z.strictObject({ type: z.literal("saved") }),
    z.strictObject({ type: z.literal("bookmark"), bookmarkId: z.uuid() }),
  ]),
  showLegend: z.boolean(),
  isInteractive: z.boolean(),
});

/** Saved map and view choices used by map blocks and their editor. */
export type MapGadgetSettings = z.infer<typeof Schema>;

/**
 * Opens saved-map blocks for page readers and publishing, preserving their
 * view while reporting the map they need.
 */
export const MapGadgetDescriptor = defineGadgetDescriptor<MapGadgetSettings>({
  kind: "map",
  settingsSchema: Schema,
  isReady: ({ mapId }) => {
    return mapId !== undefined;
  },
  getLoadRequest: ({ mapId }) => {
    return mapId ? { type: "map", mapId } : { type: "unsupported" };
  },
  getSources: ({ mapId }) => {
    return { datasetIds: [], caseTypeIds: [], mapIds: mapId ? [mapId] : [] };
  },
  getFilterFields: () => {
    return [];
  },
  getSelectFields: () => {
    return [];
  },
  getPublishNeeds: ({ mapId }) => {
    return {
      type: "data",
      datasets: [],
      mapIds: mapId ? [mapId] : [],
      caseTypes: [],
    };
  },
  toPublished: (settings) => {
    return settings;
  },
});
