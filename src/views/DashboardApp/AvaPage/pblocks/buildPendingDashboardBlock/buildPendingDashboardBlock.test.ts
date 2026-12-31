import { describe, expect, it } from "vitest";
import { buildPendingDashboardBlock } from "@/views/DashboardApp/AvaPage/pblocks/buildPendingDashboardBlock/buildPendingDashboardBlock";
import { DEFAULT_MAP_PBLOCK_SETTINGS } from "@/views/DashboardApp/AvaPage/pblocks/MapPBlock/parseMapPBlockSettings/parseMapPBlockSettings";

const M = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
const MAP = { kind: "Map", mapId: M } as const;

describe("buildPendingDashboardBlock", () => {
  it("constructs a HeadingBlock Puck item", () => {
    const item = buildPendingDashboardBlock({
      block: {
        kind: "HeadingBlock",
        text: "Hello world",
        level: 1,
      },
    });
    expect(item.type).toBe("HeadingBlock");
    const headingProps = item.props as { text: string; level: number };
    expect(headingProps.text).toBe("Hello world");
    expect(headingProps.level).toBe(1);
  });

  it("constructs a DataViz Puck item", () => {
    const item = buildPendingDashboardBlock({
      block: {
        kind: "DataViz",
        prompt: "Monthly revenue",
        sql: "SELECT 1",
        vizType: "bar",
      },
    });
    expect(item.type).toBe("DataViz");
    const props = item.props as { nlQuery: { prompt: string } };
    expect(props.nlQuery.prompt).toBe("Monthly revenue");
  });

  it("keeps placement out of Puck props", () => {
    const item = buildPendingDashboardBlock({
      block: {
        kind: "HeadingBlock",
        text: "Summary",
        position: { before: "b2" },
      },
    });
    expect(item.props).not.toHaveProperty("position");
  });

  it("constructs a Map Puck item with manual defaults and a fresh block id", () => {
    const item = buildPendingDashboardBlock({ block: MAP });

    expect(item).toEqual({
      type: "Map",
      props: {
        ...DEFAULT_MAP_PBLOCK_SETTINGS,
        id: expect.stringMatching(/^Map-/),
        mapId: M,
      },
    });
    expect(item.props).toMatchObject({
      view: { type: "saved" },
      heightPx: 480,
      showLegend: true,
      isInteractive: true,
    });
    expect(buildPendingDashboardBlock({ block: MAP }).props.id).not.toBe(
      item.props.id,
    );
  });
});
