import { describe, expect, it } from "vitest";
import { translateStoredNames } from "$/models/DataPage/translateStoredNames/translateStoredNames.ts";

const ID = "a1b2c3d4-e5f6-4711-8abc-def012345678";

describe("translateStoredNames", () => {
  it.each([
    [{ gadgetType: "dashboard" }, { gadgetType: "data_page" }],
    [{ gadgetType: "dashboard_tile" }, { gadgetType: "data_page_tile" }],
    [`See @{dashboard:${ID}}`, `See @{data_page:${ID}}`],
    [
      `See @{dashboard_tile:${ID}/block-1}`,
      `See @{data_page_tile:${ID}/block-1}`,
    ],
    [
      { type: "data", name: "agent-dashboard-block" },
      { type: "data", name: "agent-data-page-block" },
    ],
    [
      { dashboardId: ID, dashboardName: "Sales dashboard" },
      { dataPageId: ID, dataPageName: "Sales dashboard" },
    ],
  ])("reads %j as %j", (stored, expected) => {
    expect(JSON.parse(translateStoredNames(JSON.stringify(stored)))).toEqual(
      expected,
    );
  });

  it.each([
    'I typed "gadgetType":"dashboard" and "dashboardId": myself',
    "@{dashboard:not-an-id}",
    "My dashboard",
  ])("leaves what a person typed: %s", (text) => {
    expect(JSON.parse(translateStoredNames(JSON.stringify({ text })))).toEqual({
      text,
    });
  });
});
