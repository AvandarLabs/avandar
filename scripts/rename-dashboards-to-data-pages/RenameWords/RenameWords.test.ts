import { describe, expect, it } from "vitest";
import { RenameWords } from "./RenameWords";

describe("renameWords", () => {
  it.each([
    ["dashboard", "dataPage"],
    ["dashboards", "dataPages"],
    ["Dashboard", "DataPage"],
    ["DashboardClient", "DataPageClient"],
    // One word that starts with "s", not a plural
    ["DashboardShareModal", "DataPageShareModal"],
    ["useDashboardId", "useDataPageId"],
    ["numDashboards", "numDataPages"],
    ["_dashboard", "_dataPage"],
    ["$dashboardId", "$dataPageId"],
    ["DASHBOARD_LIMIT", "DATA_PAGE_LIMIT"],
    ["LEGACY_DASHBOARDS", "LEGACY_DATA_PAGES"],
    ["dashboard_id", "data_page_id"],
    ["tr_dashboards__set_updated_at", "tr__data_pages__set_updated_at"],
    ["DashboardApp", "DataPagesApp"],
  ])("writes %s as %s in code", (before, after) => {
    expect(RenameWords.renameWords({ text: before, context: "code" })).toBe(
      after,
    );
    // Running the script again changes nothing
    expect(RenameWords.renameWords({ text: after, context: "code" })).toBe(
      after,
    );
  });

  it.each([
    "max_dashboards_allowed",
    "IconLayoutDashboard",
    "dashboards-and-visualizations-inventory",
    "_rename_dashboards_to_data_pages",
    "dashboard_card",
    "dashboard_maps",
    "dashboard-mention",
  ])("keeps %s", (name) => {
    expect(RenameWords.renameWords({ text: name, context: "code" })).toBe(name);
  });
});

describe("renameValue", () => {
  it.each([
    ["dashboard", "data_page"],
    ["dashboards", "data_pages"],
    ["dashboard-list", "data-page-list"],
    // A folder in storage, and an address of our server
    ["dashboards/${id}/revisions", "data-pages/${id}/revisions"],
    [
      "supabase/functions/dashboards/index.ts",
      "supabase/functions/data-pages/index.ts",
    ],
    ["supabase/functions/dashboards", "supabase/functions/data-pages"],
    // A folder of our code
    [
      "src/clients/dashboards/DashboardClient.ts",
      "src/clients/dataPages/DataPageClient.ts",
    ],
    // Addresses in the app
    [
      "/$workspaceSlug/dashboards/$dashboardId",
      "/$workspaceSlug/dashboards/$dataPageId",
    ],
    ["/public/dashboards/abc", "/public/dashboards/abc"],
    // A folder inside a storage bucket
    [
      "/storage/v1/object/published/dashboards/${id}/revisions/",
      "/storage/v1/object/published/data-pages/${id}/revisions/",
    ],
    ["published-private/dashboards", "published-private/data-pages"],
    ["published\\/dashboards\\/", "published\\/data-pages\\/"],
    ["^/([^/]+)/dashboards${END}", "^/([^/]+)/dashboards${END}"],
    ["tabler-icon-layout-dashboard", "tabler-icon-layout-dashboard"],
    [
      "20260816020300_STORAGE-dashboard-snapshot-buckets.sql",
      "20260816020300_STORAGE-dashboard-snapshot-buckets.sql",
    ],
  ])("writes %s as %s", (before, after) => {
    expect(RenameWords.renameValue(before)).toBe(after);
  });
});

describe("renameConfig", () => {
  it("renames settings, and keeps the word in the sentences beside them", () => {
    expect(
      RenameWords.renameConfig(
        [
          "# The project needs this hook enabled in its dashboard.",
          "[functions.dashboards]",
          'entrypoint = "./functions/dashboards/index.ts"',
        ].join("\n"),
      ),
    ).toBe(
      [
        "# The project needs this hook enabled in its dashboard.",
        "[functions.data_pages]",
        'entrypoint = "./functions/data-pages/index.ts"',
      ].join("\n"),
    );
  });
});

describe("renameComment", () => {
  it.each([
    ["Opens the dashboard.", "Opens the data page."],
    ["Dashboards of a workspace", "Data pages of a workspace"],
    ["Reads `dashboard.config`", "Reads `data_page.config`"],
    ["See `DashboardClient`", "See `DataPageClient`"],
    // No "data page page"
    ["The dashboard page", "The data page"],
    // A stored value inside an expression, and an address in the app
    ['`app === "dashboards"`', '`app === "data_pages"`'],
    ["`kind !== 'dashboard'`", "`kind !== 'data_page'`"],
    ['`navigate("/dashboards")`', '`navigate("/dashboards")`'],
    // A slash between two words is not a path, but a folder is
    ["A slug for sharing/dashboard URLs", "A slug for sharing/data page URLs"],
    ["One per dashboard/map.", "One per data page/map."],
    ["Lives in clients/dashboards", "Lives in clients/dataPages"],
    // Backticks that nothing closes
    ["Write ``` before a dashboard", "Write ``` before a data page"],
  ])("writes %s as %s", (before, after) => {
    expect(RenameWords.renameComment(before)).toBe(after);
  });

  it("renames a code example, and the words after it", () => {
    expect(
      RenameWords.renameComment(
        [
          "/**",
          " * ```ts",
          ' * { dashboards: "admin" }',
          ' * { app: "dashboards" }',
          " * const id = dashboard.id;",
          " * ```",
          " * Opens the dashboard.",
          " */",
        ].join("\n"),
      ),
    ).toBe(
      [
        "/**",
        " * ```ts",
        ' * { data_pages: "admin" }',
        ' * { app: "data_pages" }',
        " * const id = dataPage.id;",
        " * ```",
        " * Opens the data page.",
        " */",
      ].join("\n"),
    );
  });
});

describe("renamePath", () => {
  it.each([
    [
      "src/views/DashboardApp/DashboardListView.tsx",
      "src/views/DataPagesApp/DataPageListView.tsx",
    ],
    [
      "src/clients/dashboards/DashboardClient.ts",
      "src/clients/dataPages/DataPageClient.ts",
    ],
    [
      "supabase/schemas/10.dashboards.sql",
      "supabase/schemas/10.data_pages.sql",
    ],
    [
      "supabase/functions/dashboards/index.ts",
      "supabase/functions/data-pages/index.ts",
    ],
    ["@sbfn/dashboards/dashboards.types", "@sbfn/data-pages/dataPages.types"],
    // The folder is part of the address
    [
      "src/routes/_auth/$workspaceSlug/dashboards/index.tsx",
      "src/routes/_auth/$workspaceSlug/dashboards/index.tsx",
    ],
  ])("moves %s to %s", (before, after) => {
    expect(RenameWords.renamePath(before)).toBe(after);
  });
});
