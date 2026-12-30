import { describe, expect, it } from "vitest";
import { renameMarkdown } from "../renameMarkdown";
import { renameSql } from "../renameSql";
import { renameTypeScript } from "../renameTypeScript";

describe("renameTypeScript", () => {
  it("tells a variable from a stored value", () => {
    expect(
      renameTypeScript({
        fileName: "example.ts",
        source: [
          'const dashboard = { type: "dashboard", dashboardId };',
          'const tiles = { dashboard: 1, dataset: 2, "case_types": 3 };',
          'type Role = "dashboards" | "data_sources";',
        ].join("\n"),
      }),
    ).toBe(
      [
        'const dataPage = { type: "data_page", dataPageId };',
        'const tiles = { data_page: 1, dataset: 2, "case_types": 3 };',
        'type Role = "data_pages" | "data_sources";',
      ].join("\n"),
    );
  });

  it("keeps every word that is translated or shown", () => {
    const source = [
      "const title = t`Delete this dashboard`;",
      "const list = <Trans>Your dashboards</Trans>;",
      'const error = new Error("The dashboard could not be saved");',
      'const label = "Dashboards";',
    ].join("\n");

    expect(renameTypeScript({ fileName: "example.tsx", source })).toBe(source);
  });

  it("renames the variable inside a translated sentence", () => {
    expect(
      renameTypeScript({
        fileName: "example.ts",
        source: "t`Open ${dashboardName} dashboard`",
      }),
    ).toBe("t`Open ${dataPageName} dashboard`");
  });

  it("renames names in a sentence and a pattern, but not after an escape", () => {
    expect(
      renameTypeScript({
        fileName: "example.ts",
        source: String.raw`const text = "\nDASHBOARD BLOCKS in dashboard_id"; const pattern = /^Page: Dashboard$/;`,
      }),
    ).toBe(
      String.raw`const text = "\nDASHBOARD BLOCKS in data_page_id"; const pattern = /^Page: Dashboard$/;`,
    );
  });

  it("keeps what the assistant's instructions name", () => {
    expect(
      renameTypeScript({
        fileName: "example.ts",
        source: [
          "const call = { dashboard: 'current', block, summary: 'Added.' };",
          "host.addDashboardBlock({ dashboard: params.dashboard, block });",
          'const line = "<dashboard_card>Cancelled.</dashboard_card>";',
          String.raw`const escaped = "\\u003cdashboard_card>";`,
          "const pattern = /to <dashboard-mention>/u;",
          'const PLACEHOLDER = "<dashboard-mention>";',
        ].join("\n"),
      }),
    ).toBe(
      [
        "const call = { dashboard: 'current', block, summary: 'Added.' };",
        "host.addDataPageBlock({ dataPage: params.dashboard, block });",
        'const line = "<dashboard_card>Cancelled.</dashboard_card>";',
        String.raw`const escaped = "\\u003cdashboard_card>";`,
        "const pattern = /to <dashboard-mention>/u;",
        'const PLACEHOLDER = "<dashboard-mention>";',
      ].join("\n"),
    );

    const serverChatPath = "supabase/functions/chat/PostChatMessages/a.ts";
    const toolText = [
      'const tool = { name: "addDashboardBlock" };',
      "const rules = `answer with \\`addDashboardBlock\\``;",
      'const isOther = call?.function?.name !== "addDashboardBlock";',
      "const list = `${a} addDashboardBlock ${b} addDashboardBlock ${c}`;",
      String.raw`const lines = "Tools:\naddDashboardBlock";`,
      "/** Parses an addDashboardBlock call: `addDashboardBlock({ kind })`. */",
      'const tags = "add_dashboard_block <dashboard_card> <dashboard_maps>";',
    ].join("\n");
    expect(
      renameTypeScript({ fileName: serverChatPath, source: toolText }),
    ).toBe(toolText);

    const appCode = [
      "const dashboardBlockRules = rules;",
      "host.addDashboardBlock({ dashboard: params.dashboard });",
      "const hostStub = { addDashboardBlock: async (request) => request };",
    ].join("\n");
    const renamedAppCode = [
      "const dataPageBlockRules = rules;",
      "host.addDataPageBlock({ dataPage: params.dashboard });",
      "const hostStub = { addDataPageBlock: async (request) => request };",
    ].join("\n");
    expect(
      renameTypeScript({ fileName: serverChatPath, source: appCode }),
    ).toBe(renamedAppCode);
    expect(
      renameTypeScript({ fileName: "example.ts", source: appCode }),
    ).toBe(renamedAppCode);

    expect(
      renameTypeScript({
        fileName: "example.ts",
        source: [
          'type Add = DataAgentHost["addDashboardBlock"];',
          'const methods = ["addDashboardBlock"];',
        ].join("\n"),
      }),
    ).toBe(
      [
        'type Add = DataAgentHost["addDataPageBlock"];',
        'const methods = ["addDataPageBlock"];',
      ].join("\n"),
    );
  });

  it("keeps the tool's argument in a call that is written out", () => {
    const source = [
      String.raw`const reply = '{"action":"add_dashboard_block","args":{"dashboard":"Budget","summary":"Added."}}';`,
      String.raw`const escaped = "{\"dashboard\":\"current\",\"summary\":\"Added.\"}";`,
      'const built = `{"dashboard":"${name}","summary":"Added."}`;',
      'const call = { name: "add_dashboard_block", arguments: { dashboard: "current", block } };',
    ];

    expect(
      renameTypeScript({ fileName: "example.ts", source: source.join("\n") }),
    ).toBe(source.join("\n"));
  });

  it("renames the same key where it is not the tool's argument", () => {
    expect(
      renameTypeScript({
        fileName: "example.ts",
        source: [
          `const counts = '{"dashboard":1}';`,
          'const call = { name: "open_page", arguments: { dashboard: "current" } };',
        ].join("\n"),
      }),
    ).toBe(
      [
        `const counts = '{"data_page":1}';`,
        'const call = { name: "open_page", arguments: { dataPage: "current" } };',
      ].join("\n"),
    );
  });

  it("renames the stored value in the attributes of written HTML", () => {
    expect(
      renameTypeScript({
        fileName: "example.ts",
        source: [
          'const html = `<span data-gadget-type="dashboard" data-gadget-id="${id}">A dashboard</span>`;',
          `const plain = "<span data-gadget-type='dashboard'>A dashboard</span>";`,
        ].join("\n"),
      }),
    ).toBe(
      [
        'const html = `<span data-gadget-type="data_page" data-gadget-id="${id}">A dashboard</span>`;',
        `const plain = "<span data-gadget-type='data_page'>A dashboard</span>";`,
      ].join("\n"),
    );
  });

  it("keeps the noun people read for a gadget", () => {
    expect(
      renameTypeScript({
        fileName: "example.ts",
        source: [
          "/** `[noun]` for each gadget, such as `[dashboard]`. */",
          "const GADGET_PLAIN_TEXT_NOUNS = {",
          '  dashboard: "dashboard",',
          '  dashboard_tile: "tile",',
          '  dataset: "dataset",',
          "};",
          'expect(plainText).toBe("[dashboard]");',
        ].join("\n"),
      }),
    ).toBe(
      [
        "/** `[noun]` for each gadget, such as `[dashboard]`. */",
        "const GADGET_PLAIN_TEXT_NOUNS = {",
        '  data_page: "dashboard",',
        '  data_page_tile: "tile",',
        '  dataset: "dataset",',
        "};",
        'expect(plainText).toBe("[dashboard]");',
      ].join("\n"),
    );
  });

  it("keeps the names of the files a person downloads", () => {
    expect(
      renameTypeScript({
        fileName: "example.ts",
        source: [
          "function buildPdfFilenameFromDashboardName(dashboardName: string) {",
          '  const filenameBase = dashboardName || "dashboard";',
          '  return `${filenameBase || "dashboard"}.pdf`;',
          "}",
          "link.download = `dashboard-qr-${Date.now()}.png`;",
          'expect(filename).toBe("dashboard.pdf");',
          'expect(filename).toBe("dashboard-qr-123.png");',
          'const role = "dashboard";',
        ].join("\n"),
      }),
    ).toBe(
      [
        "function buildPdfFilenameFromDataPageName(dataPageName: string) {",
        '  const filenameBase = dataPageName || "dashboard";',
        '  return `${filenameBase || "dashboard"}.pdf`;',
        "}",
        "link.download = `dashboard-qr-${Date.now()}.png`;",
        'expect(filename).toBe("dashboard.pdf");',
        'expect(filename).toBe("dashboard-qr-123.png");',
        'const role = "data_page";',
      ].join("\n"),
    );
  });

  it("renames the events of the PDF export, whose names go on after .pdf", () => {
    expect(
      renameTypeScript({
        fileName: "example.ts",
        source: [
          "/** Sends `dashboard.pdf_exported`. */",
          'log("dashboard.pdf_exported");',
          'log("dashboard.pdf_export_opened");',
        ].join("\n"),
      }),
    ).toBe(
      [
        "/** Sends `data_page.pdf_exported`. */",
        'log("data_page.pdf_exported");',
        'log("data_page.pdf_export_opened");',
      ].join("\n"),
    );
  });

  it("renames a comment wherever it stands", () => {
    expect(
      renameTypeScript({
        fileName: "example.tsx",
        source: [
          "function open() {",
          "  run();",
          "  // Closes the dashboard.",
          "}",
          "type Failure =",
          "  | { taken: true }",
          "  // Another dashboard has it.",
          "  | { reserved: true };",
          "const list = [",
          "  1,",
          "  /* one per dashboard */",
          "];",
          "const view = (",
          "  <div>",
          "    {/* The dashboard title */}",
          "    // Your dashboard",
          "  </div>",
          ");",
        ].join("\n"),
      }),
    ).toBe(
      [
        "function open() {",
        "  run();",
        "  // Closes the data page.",
        "}",
        "type Failure =",
        "  | { taken: true }",
        "  // Another data page has it.",
        "  | { reserved: true };",
        "const list = [",
        "  1,",
        "  /* one per data page */",
        "];",
        "const view = (",
        "  <div>",
        "    {/* The data page title */}",
        // Text on the screen, although it looks like a comment
        "    // Your dashboard",
        "  </div>",
        ");",
      ].join("\n"),
    );
  });

  it("renames import paths, tables in queries, model names and comments", () => {
    expect(
      renameTypeScript({
        fileName: "example.ts",
        source: [
          "/** The dashboard to open. */",
          'import { DashboardClient } from "@/clients/dashboards/DashboardClient";',
          "const query = `select id from public.dashboards where id = ${id}`;",
          'type Name = "Dashboard";',
        ].join("\n"),
      }),
    ).toBe(
      [
        "/** The data page to open. */",
        'import { DataPageClient } from "@/clients/dataPages/DataPageClient";',
        "const query = `select id from public.data_pages where id = ${id}`;",
        'type Name = "DataPage";',
      ].join("\n"),
    );
  });
});

describe("renameSql", () => {
  it("renames names and values, and keeps messages people may read", () => {
    expect(
      renameSql(
        [
          "-- A dashboard belongs to a workspace",
          "alter table public.dashboards add column dashboard_id uuid;",
          `create policy "Users can SELECT dashboards" on public.dashboards;`,
          "select 'dashboard'::public.resource_type;",
          "raise exception 'Publishing a dashboard needs a role';",
        ].join("\n"),
      ),
    ).toBe(
      [
        "-- A data page belongs to a workspace",
        "alter table public.data_pages add column data_page_id uuid;",
        `create policy "Users can SELECT data pages" on public.data_pages;`,
        "select 'data_page'::public.resource_type;",
        "raise exception 'Publishing a dashboard needs a role';",
      ].join("\n"),
    );
  });
});

describe("renameMarkdown", () => {
  it("renames a folder in storage that a sentence names", () => {
    expect(renameMarkdown("Files go to published/dashboards/<id>.")).toBe(
      "Files go to published/data-pages/<id>.",
    );
  });

  it("renames names and code, and keeps the word in sentences", () => {
    expect(
      renameMarkdown(
        "A dashboard is read by `DashboardClient`.\n\n```ts\nconst dashboard = 1;\n```\n",
      ),
    ).toBe(
      "A dashboard is read by `DataPageClient`.\n\n```ts\nconst dataPage = 1;\n```\n",
    );
  });
});
