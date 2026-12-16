import { Model } from "@avandar/models";
import { vi } from "vitest";
import { PLUGIN_AI_TOOLS } from "$/agent/dataAgent/pluginAiTools.gen";
import { ChatMentionToken } from "$/agent/mentions/ChatMentionToken";
import type { AgentGadgetContext } from "$/agent/mentions/AgentGadgetContext";
import type { AgentPageContext } from "$/agent/pageContext/AgentPageContext";
import type { Gadget } from "$/models/gadgets/Gadget/Gadget";
import type { AgentPageInputs } from "../runDataAgentTurn";
import type { DataAgentTurnOptions } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";
import type { AgentToolContext } from "@avandar/plugin-sdk";

/** Dataset a available to run data agent turn tests. */
export const DATASET_A = {
  /** ID used by the run data agent turn test assertions. */
  id: "bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb",
  /** Name used by the run data agent turn test assertions. */
  name: "cases.csv",
  /** Columns used by the run data agent turn test assertions. */
  columns: [
    { name: "email", dataType: "varchar" },
    { name: "last_name", dataType: "varchar" },
    { name: "state", dataType: "varchar" },
  ],
};

/** Sorts before A, so a list with it would make A's alias `t1`. */
export const DATASET_B = {
  /** ID used by the run data agent turn test assertions. */
  id: "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa",
  /** Name used by the run data agent turn test assertions. */
  name: "deaths.csv",
  /** Columns used by the run data agent turn test assertions. */
  columns: [],
};

/** Dashboard ID available to run data agent turn tests. */
export const DASHBOARD_ID = "cccccccc-3333-4333-8333-cccccccccccc";

/** Dataset ref available to run data agent turn tests. */
export const DATASET_REF: Gadget.Ref = {
  gadgetType: "dataset",
  gadgetId: DATASET_A.id,
  subId: null,
};
/** Dataset token available to run data agent turn tests. */
export const DATASET_TOKEN = ChatMentionToken.buildToken(DATASET_REF);
/** Dataset context available to run data agent turn tests. */
export const DATASET_CONTEXT = {
  kind: "dataset",
  ref: DATASET_REF,
  name: "US deaths",
} as const satisfies Extract<AgentGadgetContext, { kind: "dataset" }>;

/** Other dataset ref available to run data agent turn tests. */
export const OTHER_DATASET_REF: Gadget.Ref = {
  gadgetType: "dataset",
  gadgetId: "dddddddd-4444-4444-8444-dddddddddddd",
  subId: null,
};
/** Other dataset token available to run data agent turn tests. */
export const OTHER_DATASET_TOKEN =
  ChatMentionToken.buildToken(OTHER_DATASET_REF);
/** Other dataset context available to run data agent turn tests. */
export const OTHER_DATASET_CONTEXT: AgentGadgetContext = {
  kind: "dataset",
  ref: OTHER_DATASET_REF,
  name: "Hospital beds",
};

/** Dashboard ref available to run data agent turn tests. */
export const DASHBOARD_REF: Gadget.Ref = {
  gadgetType: "dashboard",
  gadgetId: "eeeeeeee-5555-4555-8555-eeeeeeeeeeee",
  subId: null,
};
/** Dashboard context available to run data agent turn tests. */
export const DASHBOARD_CONTEXT: AgentGadgetContext = {
  kind: "dashboard",
  ref: DASHBOARD_REF,
  name: "Weekly outbreak",
  tiles: [{ title: "Cases", chartType: "table", sql: "SELECT 1" }],
};

/** A result with only an `x` column, for a plugin tool to run against. */
export const PLUGIN_TOOL_CONTEXT = {
  slotId: "agent.tool",
  queryHandle: "query-handle-1" as AgentToolContext["queryHandle"],
  columns: [{ name: "x", dataType: "double" }],
  rowCount: 0,
} satisfies AgentToolContext;

/** Fit regression declaration available to run data agent turn tests. */
export const FIT_REGRESSION_DECLARATION = PLUGIN_AI_TOOLS.find(
  (declaration) => {
    return declaration.name === "fitRegression";
  },
)!;

/** The contexts by ref key, as the turn's loader returns them. */
export function buildGadgetContextsMap(
  ...contexts: readonly AgentGadgetContext[]
): Map<string, AgentGadgetContext> {
  return new Map(
    contexts.map((context) => {
      return [ChatMentionToken.buildRefKey(context.ref), context];
    }),
  );
}

/** Builds a minimal `DataAgentTurnOptions` fixture for turn tests. */
export function makeDataAgentTurn(
  workspaceId: string,
  content: string | readonly string[],
  chatGeneration = 0,
): DataAgentTurnOptions {
  const contents = typeof content === "string" ? [content] : content;
  /* oxlint-disable-next-line avandar/no-double-assertion --
     These tests never call the Data Explorer dispatch, and use only
     setPendingClarification from the chat panel dispatch, so both are partial
     doubles of state managers whose full action sets TypeScript cannot build */
  return {
    apiMessages: contents.map((text, index) => {
      return { role: index % 2 === 0 ? "user" : "assistant", content: text };
    }),
    workspaceId,
    currentUser: undefined,
    chatGeneration,
    parseSqlRef: { current: vi.fn() },
    dataExplorerDispatch: {},
    chatPanelDispatch: { setPendingClarification: vi.fn() },
  } as unknown as DataAgentTurnOptions;
}

/** Builds minimal `AgentPageInputs` for a workspace pathname. */
export function makeAgentPage(pathname: string): AgentPageInputs {
  return {
    pathname,
    chatPageContext: Model.make("ChatPageContext", { app: "other" }),
    dashboardEditorState: {
      activeDashboardId: undefined,
      editorData: undefined,
    } as never,
  };
}

/** Builds a dashboard `AgentPageContext` with a single table tile. */
export function makeDashboardWithTile(
  sql: string,
  title = "Cases",
): AgentPageContext {
  return {
    app: "dashboard",
    dashboard: {
      id: DASHBOARD_ID,
      name: "Outbreak",
      tiles: [{ title, chartType: "table", sql }],
    },
  };
}
