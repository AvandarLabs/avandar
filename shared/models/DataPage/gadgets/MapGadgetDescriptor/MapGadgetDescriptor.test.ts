/** Map descriptors preserve valid saved views and reject malformed settings. */
import { describe, expect, it } from "vitest";
import { GadgetDescriptors } from "$/models/DataPage/gadgets/GadgetDescriptors/GadgetDescriptors.ts";
import type { Json } from "$/types/database.types.ts";

const MAP_ID = "11111111-1111-4111-8111-111111111111";
const BOOKMARK_ID = "22222222-2222-4222-8222-222222222222";
const SETTINGS = {
  mapId: MAP_ID,
  view: { type: "saved" },
  showLegend: true,
  isInteractive: false,
};

describe("MapGadgetDescriptor", () => {
  it("is ready when a map is selected", () => {
    expect(
      GadgetDescriptors.openBlock({ kind: "map", settings: SETTINGS })?.isReady,
    ).toBe(true);
  });

  it("keeps an unselected map unready with no source or publish needs", () => {
    const opened = GadgetDescriptors.openBlock({
      kind: "map",
      settings: { ...SETTINGS, mapId: undefined },
    });
    expect(opened?.isReady).toBe(false);
    expect(opened?.sources).toEqual({
      datasetIds: [],
      caseTypeIds: [],
      mapIds: [],
    });
    expect(opened?.getPublishNeeds({ datasets: {}, caseTypes: {} })).toEqual({
      type: "data",
      datasets: [],
      caseTypes: [],
      mapIds: [],
    });
  });

  it("names only the selected map as a source and publish need", () => {
    const opened = GadgetDescriptors.openBlock({
      kind: "map",
      settings: SETTINGS,
    });
    expect(opened?.sources).toEqual({
      datasetIds: [],
      caseTypeIds: [],
      mapIds: [MAP_ID],
    });
    expect(opened?.getPublishNeeds({ datasets: {}, caseTypes: {} })).toEqual({
      type: "data",
      datasets: [],
      caseTypes: [],
      mapIds: [MAP_ID],
    });
  });

  it("offers no filter or selection fields", () => {
    const opened = GadgetDescriptors.openBlock({
      kind: "map",
      settings: SETTINGS,
    });
    expect(
      opened?.getFilterFields({
        datasets: { example: ["county"] },
        caseTypes: {},
      }),
    ).toEqual([]);
    expect(opened?.selectFields).toEqual([]);
  });

  it.each([{ type: "saved" }, { type: "bookmark", bookmarkId: BOOKMARK_ID }])(
    "publishes the %j view unchanged",
    (view) => {
      const settings = { ...SETTINGS, view };
      expect(
        GadgetDescriptors.openBlock({ kind: "map", settings })?.toPublished(),
      ).toEqual(settings);
    },
  );

  it.each([
    ["map id", { ...SETTINGS, mapId: "invalid" }],
    ["outer setting", { ...SETTINGS, future: true }],
    ["height setting", { ...SETTINGS, heightPx: 480 }],
    ["view type", { ...SETTINGS, view: { type: "future" } }],
    [
      "saved view property",
      { ...SETTINGS, view: { type: "saved", bookmarkId: BOOKMARK_ID } },
    ],
    [
      "bookmark id",
      { ...SETTINGS, view: { type: "bookmark", bookmarkId: "invalid" } },
    ],
    ["missing bookmark", { ...SETTINGS, view: { type: "bookmark" } }],
    [
      "bookmark property",
      {
        ...SETTINGS,
        view: { type: "bookmark", bookmarkId: BOOKMARK_ID, future: true },
      },
    ],
    ["missing view", { ...SETTINGS, view: undefined }],
    ["legend", { ...SETTINGS, showLegend: "yes" }],
    ["missing legend", { ...SETTINGS, showLegend: undefined }],
    ["interactivity", { ...SETTINGS, isInteractive: 1 }],
    ["missing interactivity", { ...SETTINGS, isInteractive: undefined }],
  ] satisfies Array<[string, Json]>)(
    "locks an invalid %s without replacing it with a default",
    (_name, settings) => {
      const saved = structuredClone(settings);
      expect(
        GadgetDescriptors.openBlock({ kind: "map", settings }),
      ).toBeUndefined();
      expect(settings).toEqual(saved);
    },
  );

  it("lists all built-in descriptors in registry order", () => {
    expect(
      GadgetDescriptors.all.map((descriptor) => {
        return descriptor.kind;
      }),
    ).toEqual(["embed", "static_table", "chart", "number", "map"]);
  });
});
