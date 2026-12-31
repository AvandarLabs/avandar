/** A chart's settings keep only its current query. */
import { Model } from "@avandar/models";
import { describe, expect, it } from "vitest";
import { DashboardParsers } from "$/models/Dashboard/DashboardParsers/DashboardParsers.ts";
import type { Dashboard } from "$/models/Dashboard/Dashboard.ts";

const SQL = `select "Case_Count" from "cases"`;

function _makeChart(id: string): Dashboard.T["config"] {
  return {
    type: "DataViz",
    props: {
      id,
      nlQuery: {
        prompt: `Prompt of ${id}`,
        rawSql: SQL,
        generations: [{ prompt: "Cases", rawSql: "select 1" }],
      },
      vizType: "table",
      vizConfig: { vizType: "table" },
    },
  };
}

/** The chart of `_makeChart` in the form `dashboards.config` stores. */
function _makeStoredChart(id: string): Dashboard.T["config"] {
  return {
    type: "DataViz",
    props: {
      id,
      nl_query: { prompt: `Prompt of ${id}`, raw_sql: SQL, generations: [] },
      viz_type: "table",
      viz_config: { viz_type: "table" },
    },
  };
}

/** Page data with a chart at the top, one inside layouts, and one in a zone. */
function _makePageData(
  makeChart: (id: string) => Dashboard.T["config"],
): Dashboard.T["config"] {
  const card = {
    type: "Card",
    props: { id: "card", content: [makeChart("nested")] },
  };
  const columns = { type: "Columns", props: { id: "columns", col1: [card] } };
  return {
    root: { props: { title: "Cases" } },
    content: [
      makeChart("top"),
      { type: "ParagraphBlock", props: { id: "text", text: "Intro" } },
      { type: "Section", props: { id: "section", content: [columns] } },
    ],
    zones: { legacy: [makeChart("zone")] },
  };
}

describe("DashboardParsers", () => {
  it("a chart's settings keep only its current query when a dashboard is updated", () => {
    expect(
      DashboardParsers.fromModelUpdateToDBUpdate({
        config: _makePageData(_makeChart),
      }),
    ).toEqual({ config: _makePageData(_makeStoredChart) });
  });

  it("a chart's settings keep only its current query when a dashboard is created", () => {
    const inserted = DashboardParsers.fromModelInsertToDBInsert(
      Model.make("Dashboard", {
        config: _makePageData(_makeChart),
        description: undefined,
        name: "Cases",
        ownerId:
          "22222222-2222-4222-8222-222222222222" as Dashboard.T["ownerId"],
        ownerProfileId:
          "33333333-3333-4333-8333-333333333333" as Dashboard.T["ownerProfileId"],
        slug: undefined,
        workspaceId:
          "44444444-4444-4444-8444-444444444444" as Dashboard.T["workspaceId"],
      }),
    );
    expect(inserted.config).toEqual(_makePageData(_makeStoredChart));
  });

  it("retains other dashboard settings", () => {
    const config = { settings: { ["__proto__"]: "custom value" } };
    expect(DashboardParsers.fromModelUpdateToDBUpdate({ config })).toEqual({
      config: { settings: { proto: "custom value" } },
    });
  });

  it("leaves the config out of an update that does not change it", () => {
    expect(
      DashboardParsers.fromModelUpdateToDBUpdate({ name: "Renamed" }),
    ).toEqual({ name: "Renamed" });
  });
});
