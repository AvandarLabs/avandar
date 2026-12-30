import { arr, bool, obj, oneOf, opt, str } from "@earendil-works/pi-schema";
import {
  ADD_DASHBOARD_BLOCK_TOOL,
  ADD_DASHBOARD_BLOCK_TOOL_V7,
  ADD_DASHBOARD_BLOCK_TOOL_V8,
  ADD_DASHBOARD_BLOCK_TOOL_V9,
  RENAME_DASHBOARD_TOOL,
} from "$/agent/dataAgent/dashboardAgentTools.ts";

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
  ...DATA_AGENT_TOOLS,
  ADD_DASHBOARD_BLOCK_TOOL_V8,
  RENAME_DASHBOARD_TOOL,
] as const;

const DATA_AGENT_V9_TOOLS = [
  ...DATA_AGENT_TOOLS,
  ADD_DASHBOARD_BLOCK_TOOL_V9,
  RENAME_DASHBOARD_TOOL,
] as const;

/** One built-in tool definition the proxy may serve. */
export type DataAgentToolSpec =
  | (typeof DATA_AGENT_V6_TOOLS)[number]
  | (typeof DATA_AGENT_V7_TOOLS)[number]
  | (typeof DATA_AGENT_V8_TOOLS)[number]
  | (typeof DATA_AGENT_V9_TOOLS)[number];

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
  "data-agent-v9",
] as const;

/** One served prompt version. */
export type DataAgentPromptId = (typeof DATA_AGENT_PROMPT_IDS)[number];

/**
 * The built-in tools each prompt version serves. The proxy builds every
 * request's tool list from it, then adds plugin tools for a version in
 * `PLUGIN_TOOL_PROMPT_IDS`, and the browser adds only these built-in tools,
 * so a tab on an older version never meets a tool its prompt does not
 * describe. v6 adds `add_dashboard_block`. v7 widens it with saved maps. v8
 * is v6 plus placement and `rename_dashboard`. v9 has what v7 and v8 add.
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
  "data-agent-v9": DATA_AGENT_V9_TOOLS,
};

/**
 * The version of the data agent's prompt this build uses. The browser names
 * it in the proxy URL. v7 adds saved-map discovery and Map dashboard blocks.
 * v8 adds dashboard renaming and top-level block placement, without maps. v9
 * has both.
 */
export const DATA_AGENT_PROMPT_ID: DataAgentPromptId = "data-agent-v9";

/**
 * The version for a runtime that cannot read saved maps: the desktop app, and
 * the tool list of the offline agent. It offers every dashboard edit that
 * `DATA_AGENT_PROMPT_ID` does except `Map` blocks.
 */
export const MAPLESS_DATA_AGENT_PROMPT_ID: DataAgentPromptId = "data-agent-v8";

/**
 * The prompt versions that offer `Map` dashboard blocks. The proxy loads the
 * workspace's saved maps only for these, and only these list them.
 */
export const DASHBOARD_MAP_PROMPT_IDS: readonly DataAgentPromptId[] = [
  "data-agent-v7",
  "data-agent-v9",
];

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
  "data-agent-v9",
];

/** Whether the proxy serves a prompt version. */
export function isDataAgentPromptId(value: string): value is DataAgentPromptId {
  return (DATA_AGENT_PROMPT_IDS as readonly string[]).includes(value);
}
