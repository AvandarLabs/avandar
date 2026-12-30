import { describe, expect, it } from "vitest";
import { buildPendingDashboardBlock } from "@/views/DashboardApp/AvaPage/pblocks/buildPendingDashboardBlock/buildPendingDashboardBlock";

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
});
