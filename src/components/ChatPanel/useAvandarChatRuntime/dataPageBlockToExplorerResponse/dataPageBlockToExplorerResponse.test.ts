import { Model } from "@avandar/models";
import { describe, expect, it } from "vitest";
import { dataPageBlockToExplorerResponse } from "./dataPageBlockToExplorerResponse";

const SQL = 'SELECT "date", SUM("deaths") FROM "abc" GROUP BY 1';

describe("dataPageBlockToExplorerResponse", () => {
  it("turns a chart block into SQL for the explorer and the chart type to show", () => {
    const converted = dataPageBlockToExplorerResponse(
      Model.make("ChatResponse", {
        assistantText: "Monthly US deaths over the whole period.",
        dataPageBlock: {
          kind: "DataViz",
          prompt: "US deaths over time",
          sql: SQL,
          vizType: "line",
        },
      }),
    );

    expect(converted).toEqual({
      kind: "chart",
      vizType: "line",
      response: Model.make("ChatResponse", {
        assistantText: "Monthly US deaths over the whole period.",
        generatedSql: { sql: SQL, prompt: "US deaths over time" },
      }),
    });
  });

  it("uses the chart's label as the reply when the model wrote no text", () => {
    const converted = dataPageBlockToExplorerResponse(
      Model.make("ChatResponse", {
        assistantText: "",
        dataPageBlock: {
          kind: "DataViz",
          prompt: "US deaths by month",
          sql: SQL,
          vizType: "line",
        },
      }),
    );

    expect(converted.response.assistantText).toBe("US deaths by month");
  });

  it("flags a non-chart block, which only a dashboard can hold", () => {
    expect(
      dataPageBlockToExplorerResponse(
        Model.make("ChatResponse", {
          assistantText: "Added a heading to your dashboard.",
          dataPageBlock: { kind: "HeadingBlock", text: "COVID in the US" },
        }),
      ).kind,
    ).toBe("data_page_only");
  });

  it("flags a Map block as data_page_only without producing SQL", () => {
    const adapted = dataPageBlockToExplorerResponse(
      Model.make("ChatResponse", {
        assistantText: "Added a map to your dashboard.",
        dataPageBlock: {
          kind: "Map",
          mapId: "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa",
        },
      }),
    );

    expect(adapted.kind).toBe("data_page_only");
    expect(adapted.response.generatedSql).toBeUndefined();
  });

  it("leaves a response without a dashboard block as it is", () => {
    const response = Model.make("ChatResponse", {
      assistantText: "",
      generatedSql: { sql: SQL, prompt: "deaths" },
    });
    expect(dataPageBlockToExplorerResponse(response)).toEqual({
      kind: "unchanged",
      response,
    });
  });
});
