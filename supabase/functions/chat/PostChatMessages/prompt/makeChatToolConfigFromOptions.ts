import { propEq } from "@avandar/utils";
import { buildDataExplorerToolDefinitions } from "@sbfn/chat/buildDataExplorerToolDefinitions/buildDataExplorerToolDefinitions.ts";
import {
  CREATE_CASE_TYPES_TOOL_DEFINITIONS,
  PROPOSE_CASE_TYPE_TOOL_DEFINITIONS,
} from "@sbfn/chat/PostChatMessages/prompt/caseManagerToolDefinitions.ts";
import type { ChatPageContext } from "$/models/chat/ChatPageContext/ChatPageContext.ts";

const DASHBOARD_TOOL_DEFINITIONS = [
  {
    type: "function",
    function: {
      name: "addDashboardBlock",
      description:
        "Add a new top-level dashboard block (P-block) to the page the user is editing, optionally placed at top, bottom, or before/after a current-turn inventory block token. Set `kind` and the fields for that block type.",
      parameters: {
        type: "object",
        properties: {
          kind: {
            type: "string",
            enum: [
              "DataViz",
              "HeadingBlock",
              "ParagraphBlock",
              "QuoteBlock",
              "DividerBlock",
              "CalloutBlock",
              "ListBlock",
              "CodeBlock",
              "TableBlock",
              "Card",
            ],
            description:
              "Block type to create. Use HeadingBlock for section headings inside the page (use renameDashboard for the dashboard's own title), ParagraphBlock for body text, DataViz only for SQL-driven charts/tables.",
          },
          prompt: {
            type: "string",
            description: "DataViz only: short label for the chart.",
            maxLength: 200,
          },
          sql: {
            type: "string",
            description:
              "DataViz only: DuckDB SELECT. Use the short table aliases from the schema (t0, t1, …). Wrap aliases and column names in double quotes.",
          },
          vizType: {
            type: "string",
            enum: ["table", "bar", "line", "area", "scatter", "pie"],
            description: "DataViz only: visualization type.",
          },
          text: {
            type: "string",
            description: "HeadingBlock or ParagraphBlock: display text.",
          },
          level: {
            type: "number",
            description: "HeadingBlock only: 1, 2, 3, or 4.",
          },
          align: {
            type: "string",
            enum: ["left", "center", "right"],
            description: "HeadingBlock or ParagraphBlock alignment.",
          },
          quote: {
            type: "string",
            description: "QuoteBlock: quotation body.",
          },
          cite: {
            type: "string",
            description: "QuoteBlock: attribution.",
          },
          title: {
            type: "string",
            description: "CalloutBlock or Card title.",
          },
          body: {
            type: "string",
            description: "CalloutBlock body text.",
          },
          tone: {
            type: "string",
            enum: ["info", "warning", "neutral"],
            description: "CalloutBlock tone.",
          },
          items: {
            type: "array",
            items: { type: "string" },
            description: "ListBlock: list item strings.",
          },
          listType: {
            type: "string",
            enum: ["ordered", "unordered"],
            description: "ListBlock list style.",
          },
          code: {
            type: "string",
            description: "CodeBlock source code.",
          },
          language: {
            type: "string",
            description: "CodeBlock language hint.",
          },
          data: {
            type: "string",
            description: "TableBlock: CSV or delimited table text.",
          },
          delimiter: {
            type: "string",
            enum: ["comma", "tab", "pipe"],
            description: "TableBlock delimiter.",
          },
          hasHeader: {
            type: "boolean",
            description: "TableBlock: first row is header.",
          },
          position: {
            description:
              'Optional top-level placement: "top", "bottom", { before: "bN" }, or { after: "bN" }. Omit to append at the bottom.',
            oneOf: [
              { type: "string", enum: ["top", "bottom"] },
              {
                type: "object",
                properties: {
                  before: { type: "string", pattern: "^b[1-9][0-9]*$" },
                },
                required: ["before"],
                additionalProperties: false,
              },
              {
                type: "object",
                properties: {
                  after: { type: "string", pattern: "^b[1-9][0-9]*$" },
                },
                required: ["after"],
                additionalProperties: false,
              },
            ],
          },
        },
        required: ["kind"],
        additionalProperties: false,
      },
    },
  },
] as const;

const RENAME_DASHBOARD_TOOL_DEFINITIONS = [
  {
    type: "function",
    function: {
      name: "renameDashboard",
      description:
        "Rename the dashboard currently open in the editor. Use for dashboard title requests, not for adding a HeadingBlock or chart title.",
      parameters: {
        type: "object",
        properties: {
          title: {
            type: "string",
            description:
              "New plain-text dashboard title (1 to 200 characters).",
            minLength: 1,
            maxLength: 200,
          },
        },
        required: ["title"],
        additionalProperties: false,
      },
    },
  },
] as const;

/** Builds the OpenRouter tool catalog for unified chat. */
export function makeChatToolConfigFromOptions(
  options: Readonly<{
    clarificationCapReached: boolean;
    app?: ChatPageContext.ChatApp;
    dashboardId?: string;
  }>,
): Record<string, unknown> {
  const explorerTools = buildDataExplorerToolDefinitions(
    options.clarificationCapReached,
  );
  const clarifyTools = explorerTools.filter(propEq("function.name", "clarify"));
  if (options.app === "case-manager") {
    return {
      tools: [
        ...clarifyTools,
        ...PROPOSE_CASE_TYPE_TOOL_DEFINITIONS,
        ...CREATE_CASE_TYPES_TOOL_DEFINITIONS,
      ],
      tool_choice: "auto",
    };
  }
  const generateSqlTools = explorerTools.filter(
    propEq("function.name", "generateSql"),
  );
  const canAddBlock =
    options.app === undefined ||
    options.app === "data-explorer" ||
    (options.app === "dashboards" && Boolean(options.dashboardId));
  const dashboardTools = canAddBlock ? DASHBOARD_TOOL_DEFINITIONS : [];
  const renameTools =
    options.app === "dashboards" && Boolean(options.dashboardId)
      ? RENAME_DASHBOARD_TOOL_DEFINITIONS
      : [];
  const tools = [
    ...clarifyTools,
    ...generateSqlTools,
    ...dashboardTools,
    ...renameTools,
  ];
  return { tools, tool_choice: "auto" };
}
