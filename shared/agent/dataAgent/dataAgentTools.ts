import {
  arr,
  bool,
  int,
  obj,
  oneOf,
  opt,
  str,
} from "@earendil-works/pi-schema";
import {
  DASHBOARD_BLOCK_KINDS,
  DASHBOARD_BLOCK_KINDS_V6,
  DASHBOARD_VIZ_TYPES,
} from "$/agent/dashboardBlocks/DashboardBlockFields.ts";

/*
 * The data agent's tools as the model sees them: name, description, and
 * argument schema. The browser's tools (src/lib/agent/dataAgent) add what
 * runs, and the agent proxy sends exactly these to the model, so the two can
 * never disagree about a tool.
 */

const RUN_QUERY_PARAMETERS = obj({
  sql: str({
    description: "One DuckDB SELECT or WITH statement over the aliases.",
  }),
  summary: str({
    description:
      "One or two plain sentences for the user: what the result shows, the dataset, and your choices.",
  }),
  chart: opt(
    oneOf(["bar", "line", "area", "scatter", "pie"], {
      description: "Only when the user asked for a chart, graph, or plot.",
    }),
  ),
});

/** Runs the query that answers the question and shows it to the user. */
export const RUN_QUERY_TOOL = {
  /** Name exposed by `RUN_QUERY_TOOL`. */
  name: "run_query",
  /** Label exposed by `RUN_QUERY_TOOL`. */
  label: "Run query",
  /** Description exposed by `RUN_QUERY_TOOL`. */
  description:
    "Runs the one DuckDB query that answers a question about rows and shows its result to the user as a table or chart. Returns only the row count and column names. A result ends your turn. Do not use it to list or compare columns: those are already under DATASETS.",
  /** Parameters exposed by `RUN_QUERY_TOOL`. */
  parameters: RUN_QUERY_PARAMETERS,
};

const LOOKUP_VALUES_PARAMETERS = obj({
  table: str({ description: "Dataset alias, such as t0." }),
  column: str({ description: "Text column to search." }),
  values: arr(
    obj({
      named: str({ description: "What the user wrote, such as UK." }),
      forms: arr(str(), {
        description:
          "Stored forms to try that mean exactly the same thing: full name, abbreviation, code.",
      }),
    }),
    { description: "One entry per value the user named." },
  ),
  question: str({
    description:
      "Question for the user if the device cannot settle it, such as: Which of these is the UK?",
  }),
});

/** Finds how values the user named are stored, on the user's device. */
export const LOOKUP_VALUES_TOOL = {
  /** Name exposed by `LOOKUP_VALUES_TOOL`. */
  name: "lookup_values",
  /** Label exposed by `LOOKUP_VALUES_TOOL`. */
  label: "Look up values",
  /** Description exposed by `LOOKUP_VALUES_TOOL`. */
  description:
    "Finds how values the user named are stored in a text column. Runs on the user's device; returns only matching stored values or the user's pick.",
  /** Parameters exposed by `LOOKUP_VALUES_TOOL`. */
  parameters: LOOKUP_VALUES_PARAMETERS,
};

const ASK_USER_PARAMETERS = obj({
  question: str({ description: "One neutral question, under 20 words." }),
  options: arr(str(), {
    minItems: 2,
    maxItems: 5,
    description: "Answers the data can support.",
  }),
  multi: opt(bool({ description: "Whether the user may pick several." })),
});

/** Asks the user one short question with options. */
export const ASK_USER_TOOL = {
  /** Name exposed by `ASK_USER_TOOL`. */
  name: "ask_user",
  /** Label exposed by `ASK_USER_TOOL`. */
  label: "Ask the user",
  /** Description exposed by `ASK_USER_TOOL`. */
  description:
    "Asks the user one short question with options and returns the answer. Only for choices that change who or what is counted.",
  /** Parameters exposed by `ASK_USER_TOOL`. */
  parameters: ASK_USER_PARAMETERS,
};

const DESCRIBE_COLUMNS_PARAMETERS = obj({
  table: str({ description: "Dataset alias, such as t0." }),
  columns: arr(str(), {
    minItems: 1,
    maxItems: 12,
    description: "Exact column names. Only the columns the question needs.",
  }),
  labels: bool({
    description:
      "True when you need to know which labels the columns hold. False to check only empty cells and formats.",
  }),
});

/** Tells the model what columns hold, read on the user's device. */
export const DESCRIBE_COLUMNS_TOOL = {
  /** Name exposed by `DESCRIBE_COLUMNS_TOOL`. */
  name: "describe_columns",
  /** Label exposed by `DESCRIBE_COLUMNS_TOOL`. */
  label: "Describe columns",
  /** Description exposed by `DESCRIBE_COLUMNS_TOOL`. */
  description:
    "Tells you what columns hold: the share of empty cells, how many different values, how dates or numbers are stored, and, when labels is true, every label of a short category column. Runs on the user's device and shows the user no result. Never returns rows. Labels of a personal, address, or free-text column are never available.",
  /** Parameters exposed by `DESCRIBE_COLUMNS_TOOL`. */
  parameters: DESCRIBE_COLUMNS_PARAMETERS,
};

const DASHBOARD_BLOCK_SHARED_FIELDS = {
  prompt: opt(str({ description: "DataViz: a short chart title." })),
  sql: opt(
    str({
      description:
        "DataViz: one DuckDB SELECT or WITH statement over the aliases.",
    }),
  ),
  vizType: opt(
    oneOf(DASHBOARD_VIZ_TYPES, { description: "DataViz: how to show it." }),
  ),
  text: opt(str({ description: "HeadingBlock or ParagraphBlock text." })),
  level: opt(int({ description: "HeadingBlock: 1 to 4." })),
  align: opt(oneOf(["left", "center", "right"])),
  quote: opt(str({ description: "QuoteBlock: the quotation." })),
  cite: opt(str({ description: "QuoteBlock: who said it." })),
  title: opt(str({ description: "CalloutBlock or Card title." })),
  body: opt(str({ description: "CalloutBlock body." })),
  tone: opt(oneOf(["info", "warning", "neutral"])),
  items: opt(arr(str(), { description: "ListBlock items." })),
  listType: opt(oneOf(["ordered", "unordered"])),
  code: opt(str({ description: "CodeBlock source." })),
  language: opt(str({ description: "CodeBlock language." })),
  data: opt(str({ description: "TableBlock: CSV text." })),
  delimiter: opt(oneOf(["comma", "tab", "pipe"])),
  hasHeader: opt(bool({ description: "TableBlock: first row is a header." })),
};

const DASHBOARD_BLOCK_PARAMETERS = obj({
  kind: oneOf(DASHBOARD_BLOCK_KINDS_V6, {
    description:
      "DataViz for a chart or table from SQL. Every other kind holds text you write.",
  }),
  ...DASHBOARD_BLOCK_SHARED_FIELDS,
});

const DASHBOARD_BLOCK_PARAMETERS_V7 = obj({
  kind: oneOf(DASHBOARD_BLOCK_KINDS, {
    description:
      "DataViz for a chart or table from SQL. Map for a saved workspace map. Every other kind holds text you write.",
  }),
  ...DASHBOARD_BLOCK_SHARED_FIELDS,
  mapId: opt(
    str({
      description: "Map: exact saved map id from SAVED MAPS DATA.",
    }),
  ),
});

const ADD_DASHBOARD_BLOCK_PARAMETERS = obj({
  dashboard: str({
    description:
      'The dashboard\'s name exactly as you saw it, or "current" for the dashboard on the current page.',
  }),
  block: DASHBOARD_BLOCK_PARAMETERS,
  summary: str({
    description: "One sentence for the user: what you added, and where.",
  }),
});

const ADD_DASHBOARD_BLOCK_PARAMETERS_V7 = obj({
  dashboard: str({
    description:
      'The dashboard\'s name exactly as you saw it, or "current" for the dashboard on the current page.',
  }),
  block: DASHBOARD_BLOCK_PARAMETERS_V7,
  summary: str({
    description: "One sentence for the user: what you added, and where.",
  }),
});

/** Adds one block to a dashboard (v6 schema without Map). */
export const ADD_DASHBOARD_BLOCK_TOOL = {
  /** Name exposed by `ADD_DASHBOARD_BLOCK_TOOL`. */
  name: "add_dashboard_block",
  /** Label exposed by `ADD_DASHBOARD_BLOCK_TOOL`. */
  label: "Add to dashboard",
  /** Description exposed by `ADD_DASHBOARD_BLOCK_TOOL`. */
  description:
    "Adds one block to a dashboard: a chart or table from SQL, or text you write. The dashboard open in the editor gets it unsaved; any other dashboard gets it after the user confirms a card. Only when the user asks to add something to a dashboard. Returns only what happened, never rows.",
  /** Parameters exposed by `ADD_DASHBOARD_BLOCK_TOOL`. */
  parameters: ADD_DASHBOARD_BLOCK_PARAMETERS,
};

/** Adds one block to a dashboard (v7 schema with saved Map support). */
export const ADD_DASHBOARD_BLOCK_TOOL_V7 = {
  /** Name exposed by `ADD_DASHBOARD_BLOCK_TOOL_V7`. */
  name: "add_dashboard_block",
  /** Label exposed by `ADD_DASHBOARD_BLOCK_TOOL_V7`. */
  label: "Add to dashboard",
  /** Description exposed by `ADD_DASHBOARD_BLOCK_TOOL_V7`. */
  description:
    "Adds one block to a dashboard: a chart or table from SQL, a saved workspace map (kind Map with mapId), or text you write. The dashboard open in the editor gets it unsaved; any other dashboard gets it after the user confirms a card. Only when the user asks to add something to a dashboard. Returns only what happened, never rows.",
  /** Parameters exposed by `ADD_DASHBOARD_BLOCK_TOOL_V7`. */
  parameters: ADD_DASHBOARD_BLOCK_PARAMETERS_V7,
};

/**
 * The built-in tools prompts v1 to v5 serve, in the order the model sees
 * them. Plugin tools, when a version offers them, follow the built-in ones.
 */
export const DATA_AGENT_TOOLS = [
  RUN_QUERY_TOOL,
  LOOKUP_VALUES_TOOL,
  ASK_USER_TOOL,
] as const;

const DATA_AGENT_V6_TOOLS = [
  ...DATA_AGENT_TOOLS,
  ADD_DASHBOARD_BLOCK_TOOL,
] as const;

const DATA_AGENT_V7_TOOLS = [
  ...DATA_AGENT_TOOLS,
  ADD_DASHBOARD_BLOCK_TOOL_V7,
] as const;

const DATA_AGENT_V8_TOOLS = [
  ...DATA_AGENT_V7_TOOLS,
  DESCRIBE_COLUMNS_TOOL,
] as const;

/** One built-in tool definition the proxy may serve. */
export type DataAgentToolSpec =
  | (typeof DATA_AGENT_V6_TOOLS)[number]
  | (typeof DATA_AGENT_V8_TOOLS)[number];

/**
 * Every prompt version the agent proxy serves. A tab opened before a deploy
 * keeps naming the version it loaded, so older versions stay served until
 * no open tab can still use them.
 */
export const DATA_AGENT_PROMPT_IDS = [
  "data-agent-v1",
  "data-agent-v2",
  "data-agent-v3",
  "data-agent-v4",
  "data-agent-v5",
  "data-agent-v6",
  "data-agent-v7",
  "data-agent-v8",
] as const;

/** One served prompt version. */
export type DataAgentPromptId = (typeof DATA_AGENT_PROMPT_IDS)[number];

/**
 * The built-in tools each prompt version serves. The proxy builds every
 * request's tool list from it, then adds plugin tools for a version in
 * `PLUGIN_TOOL_PROMPT_IDS`, and the browser adds only these built-in tools,
 * so a tab on an older version never meets a tool its prompt does not
 * describe. v6 adds `add_dashboard_block`; v7 widens it with saved maps; v8
 * adds `describe_columns`.
 */
export const DATA_AGENT_TOOLS_BY_PROMPT_ID: Readonly<
  Record<DataAgentPromptId, readonly DataAgentToolSpec[]>
> = {
  "data-agent-v1": DATA_AGENT_TOOLS,
  "data-agent-v2": DATA_AGENT_TOOLS,
  "data-agent-v3": DATA_AGENT_TOOLS,
  "data-agent-v4": DATA_AGENT_TOOLS,
  "data-agent-v5": DATA_AGENT_TOOLS,
  "data-agent-v6": DATA_AGENT_V6_TOOLS,
  "data-agent-v7": DATA_AGENT_V7_TOOLS,
  "data-agent-v8": DATA_AGENT_V8_TOOLS,
};

/**
 * The version of the data agent's prompt this build uses. The browser names
 * it in the proxy URL. v8 adds `describe_columns` and the rules for using it.
 */
export const DATA_AGENT_PROMPT_ID: DataAgentPromptId = "data-agent-v8";

/**
 * The prompt versions whose TOOLS section describes plugin tools. The proxy
 * offers plugin tools only to these, since a tab on an older version has no
 * code to run them.
 */
export const PLUGIN_TOOL_PROMPT_IDS: readonly DataAgentPromptId[] = [
  "data-agent-v4",
  "data-agent-v5",
  "data-agent-v6",
  "data-agent-v7",
  "data-agent-v8",
];

/**
 * The prompt versions that can put a saved map on a dashboard. Their system
 * prompt lists the workspace's saved maps, the proxy loads them, and
 * `add_dashboard_block` accepts a Map block.
 */
export const SAVED_MAP_PROMPT_IDS: readonly DataAgentPromptId[] = [
  "data-agent-v7",
  "data-agent-v8",
];

/** Whether the proxy serves a prompt version. */
export function isDataAgentPromptId(value: string): value is DataAgentPromptId {
  return (DATA_AGENT_PROMPT_IDS as readonly string[]).includes(value);
}
