import { describe, expect, it } from "vitest";
import { isNuxMilestoneRouteCurrent } from "@/components/Nux/NuxRoot/isNuxMilestoneRouteCurrent/isNuxMilestoneRouteCurrent";

const WORKSPACE_SLUG = "acme";
const DATA_PAGE_ID = "11111111-1111-4111-8111-111111111111";

describe("isNuxMilestoneRouteCurrent", () => {
  it("is true on the import page for add_dataset", () => {
    expect(
      isNuxMilestoneRouteCurrent({
        route: { kind: "data_import" },
        pathname: `/${WORKSPACE_SLUG}/data-manager/data-import`,
        recentDataPageId: undefined,
      }),
    ).toBe(true);
  });

  it("is false on the explorer for add_dataset", () => {
    expect(
      isNuxMilestoneRouteCurrent({
        route: { kind: "data_import" },
        pathname: `/${WORKSPACE_SLUG}/data-explorer`,
        recentDataPageId: undefined,
      }),
    ).toBe(false);
  });

  it("is true on the explorer for run_query", () => {
    expect(
      isNuxMilestoneRouteCurrent({
        route: { kind: "data_explorer" },
        pathname: `/${WORKSPACE_SLUG}/data-explorer`,
        recentDataPageId: undefined,
      }),
    ).toBe(true);
  });

  it("is true on the captured dashboard editor for share_data_page", () => {
    expect(
      isNuxMilestoneRouteCurrent({
        route: { kind: "data_page_editor" },
        pathname: `/${WORKSPACE_SLUG}/dashboards/edit/${DATA_PAGE_ID}`,
        recentDataPageId: DATA_PAGE_ID,
      }),
    ).toBe(true);
  });

  it("is false on a different dashboard editor for share_data_page", () => {
    expect(
      isNuxMilestoneRouteCurrent({
        route: { kind: "data_page_editor" },
        pathname: `/${WORKSPACE_SLUG}/dashboards/edit/22222222-2222-4222-8222-222222222222`,
        recentDataPageId: DATA_PAGE_ID,
      }),
    ).toBe(false);
  });

  it("is false on the explorer for share_data_page", () => {
    expect(
      isNuxMilestoneRouteCurrent({
        route: { kind: "data_page_editor" },
        pathname: `/${WORKSPACE_SLUG}/data-explorer`,
        recentDataPageId: DATA_PAGE_ID,
      }),
    ).toBe(false);
  });
});
