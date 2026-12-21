import type { LocalLlm } from "@/lib/agent/localModels/LocalLlm";

/** Where an offline message goes: the data tools, or a plain reply. */
export type OfflineMessageRoute = "data" | "chat";

const ROUTER_PROMPT = `You sort messages sent to the assistant of a data app.
data: a question or request about the user's datasets: numbers, totals, trends, rankings, comparisons, charts, tables, or a follow-up that changes the previous answer ("now by week", "only Texas").
chat: anything else: a greeting, thanks, how to use the app, asking to show, create, or add a map to a dashboard (offline chat cannot discover or insert saved maps), or general knowledge that is not in the datasets.
Reply with JSON: {"route": "data"} or {"route": "chat"}.`;

const ROUTE_SCHEMA = {
  type: "object",
  properties: { route: { type: "string", enum: ["data", "chat"] } },
  required: ["route"],
  additionalProperties: false,
};

/** Messages that are plainly conversation, not a question about data. */
const CHAT_PATTERN =
  /^((hi|hello|hey)( there)?|thanks|thank you|thx|ok|okay|great|cool|bye|good (morning|afternoon|evening))[\s!.,]*$|^(how do i|how can i|what can you|who are you|what are you|help\b)/i;

/** A request to change a dashboard, which only the data tools can do. */
const DASHBOARD_PATTERN = /\bdashboards?\b/i;

/** A request for a saved map or map visualization in English or Spanish. */
const MAP_WORD_PATTERN = /\b(maps?|mapas?)\b/i;

/** Ordinary row, metric, or column queries that happen to mention "map". */
const ROW_METRIC_QUERY_PATTERN =
  /\b(how many|how much|count|counts|sum|average|mean|median|total|totals|rate|percent|share|rows?|records?|columns?)\b/i;

/** True when a message names a dashboard. */
export function namesDashboard(message: string): boolean {
  return DASHBOARD_PATTERN.test(message);
}

/**
 * True when a message asks for a map (English or Spanish) rather than an
 * ordinary row or metric query that happens to contain the word "map".
 */
export function isOfflineMapRequest(message: string): boolean {
  return (
    MAP_WORD_PATTERN.test(message) && !ROW_METRIC_QUERY_PATTERN.test(message)
  );
}

/** True when a message uses ordinary data-analysis query words. */
export function isOfflineDataQueryMessage(message: string): boolean {
  return DATA_PATTERN.test(message) || ROW_METRIC_QUERY_PATTERN.test(message);
}

/** Words that only a question about the data would use. */
const DATA_PATTERN =
  /\b(how many|how much|total|count|sum|average|mean|median|most|least|top|highest|lowest|trend|over time|per|by (day|week|month|year|state|county|country|region)|daily|weekly|monthly|yearly|compare|vs|versus|chart|graph|plot|table|show|list|which|when|where|rate|percent|share|change|growth|increase|decrease|rank)\b/i;

/**
 * Settles the clear cases without a model call: greetings, thanks, map
 * requests, and how-to questions are chat; a message using analysis words,
 * naming a dataset, or naming a dashboard is data. Returns undefined when
 * only a model can tell.
 */
export function routeOfflineMessageByRules(
  message: string,
  datasetNames: readonly string[],
): OfflineMessageRoute | undefined {
  const text = message.trim();
  if (CHAT_PATTERN.test(text) || isOfflineMapRequest(text)) {
    return "chat";
  }
  if (namesDashboard(text)) {
    return "data";
  }
  const namesDataset = datasetNames.some((name) => {
    const stem = name.replace(/\.[a-z0-9]+$/i, "").toLowerCase();
    return stem.length > 2 && text.toLowerCase().includes(stem);
  });
  return DATA_PATTERN.test(text) || namesDataset ? "data" : undefined;
}

/**
 * Routes one message: by rules when they settle it, otherwise with a short,
 * schema-constrained call to a local model. Most Data Explorer messages are
 * settled by rules, which saves a model call and keeps the answer model's
 * cached prompt warm. A data question must run a query before the agent
 * may reply; a chat message may be answered in words. Anything unreadable
 * counts as data, since that is what the Data Explorer is for.
 */
export async function classifyOfflineMessage(
  llm: LocalLlm,
  options: Readonly<{
    modelId: string;
    message: string;
    datasetNames: readonly string[];
    previousMessage?: string;
  }>,
): Promise<OfflineMessageRoute> {
  const byRules = routeOfflineMessageByRules(
    options.message,
    options.datasetNames,
  );
  if (byRules) {
    return byRules;
  }
  const previous = options.previousMessage
    ? `Previous message: ${options.previousMessage}\n`
    : "";
  const completion = await llm.complete({
    modelId: options.modelId,
    messages: [
      { role: "system", content: ROUTER_PROMPT },
      {
        role: "user",
        content: `Datasets: ${options.datasetNames.join(", ")}\n${previous}Message: ${options.message}`,
      },
    ],
    maxTokens: 20,
    temperature: 0,
    jsonSchema: ROUTE_SCHEMA,
  });
  return completion.text.includes('"chat"') ? "chat" : "data";
}
