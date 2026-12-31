import { describe, expect, it } from "vitest";
import {
  countDataPageTiles,
  findDataPageTile,
} from "@/clients/dataPages/findDataPageTile/findDataPageTile";

const CONFIG = {
  root: { props: { title: "Measles" } },
  content: [
    {
      type: "DataViz",
      props: {
        id: "DataViz-top",
        nlQuery: { prompt: "Weekly cases" },
        vizType: "line",
      },
    },
    {
      type: "Grid",
      props: {
        id: "Grid-1",
        r1c1: [
          {
            type: "DataViz",
            props: {
              id: "DataViz-nested",
              nlQuery: { prompt: "By borough" },
              vizType: "bar",
            },
          },
        ],
      },
    },
    { type: "Text", props: { id: "Text-1" } },
  ],
};

describe("findDataPageTile", () => {
  it("finds a top-level tile", () => {
    expect(findDataPageTile(CONFIG, "DataViz-top")).toEqual({
      id: "DataViz-top",
      prompt: "Weekly cases",
      vizType: "line",
    });
  });

  it("finds a tile nested in a layout slot", () => {
    expect(findDataPageTile(CONFIG, "DataViz-nested")).toEqual({
      id: "DataViz-nested",
      prompt: "By borough",
      vizType: "bar",
    });
  });

  it("reads a viz type this build does not know as undefined", () => {
    const config = {
      type: "DataViz",
      props: { id: "DataViz-future", vizType: "sankey" },
    };
    expect(findDataPageTile(config, "DataViz-future")).toEqual({
      id: "DataViz-future",
      prompt: undefined,
      vizType: undefined,
    });
  });

  it("reads a plugin chart tile's viz type as plugin", () => {
    const config = {
      type: "DataViz",
      props: { id: "DataViz-plugin", vizType: "plugin" },
    };
    expect(findDataPageTile(config, "DataViz-plugin")?.vizType).toBe("plugin");
  });

  it("returns undefined for a block id that is not in the config", () => {
    expect(findDataPageTile(CONFIG, "DataViz-gone")).toBeUndefined();
  });

  it("returns undefined for a block that is not a tile", () => {
    expect(findDataPageTile(CONFIG, "Text-1")).toBeUndefined();
  });

  it("counts every tile at any depth", () => {
    expect(countDataPageTiles(CONFIG)).toBe(2);
  });
});
