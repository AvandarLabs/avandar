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
const DASHBOARD_PATTERN = /\b(dashboards?|tableros?|paneles?)\b/i;

/** A standalone map word in English or Spanish (never `map_type`). */
const MAP_WORD_PATTERN = /\b(maps?|mapas?)\b/i;

/** Table, column, or attribute queries mentioning a table/field named map. */
const TABLE_OR_FIELD_MAP_PATTERN =
  /\b(tabla|columna|campo|table|column|field)\s+(de\s+)?(maps?|mapas?)\b|\b(rows?|records?|columns?|fields?|filas?|registros?|columnas?|campos?)\b.*\b(maps?|mapas?)\b|\b(maps?|mapas?)\s+(table|column|field|type|score|counts?|values?|status|id|code|name)\b/i;

/** Explicit visualization or saved-map phrasing in English or Spanish. */
const EXPLICIT_MAP_INTENT_PATTERN =
  /\b((a|the|this|that|saved|new|another)\s+maps?|maps?\s+of|on\s+a\s+map|as\s+a\s+map)\b|\b((un|el|este|ese|otro|nuevo)\s+mapa|los\s+mapas|mapas?\s+(de|guardados?)|en\s+un\s+mapa|como\s+(un\s+)?mapa)\b|\b(add|put|pin|embed|create|open|show|display|view|build|make)\b.{0,40}\b(maps?|mapas?)\b|\b(añad\w*|agreg\w*|pon\w*|crea\w*|muestr\w*|ver|abre|abrir|usar|usa)\b.{0,40}\b(mapas?)\b/i;

/** Ordinary row, metric, or column queries in English or Spanish. */
const ROW_METRIC_QUERY_PATTERN =
  /\b(how many|how much|count|counts|sum|average|mean|median|total|totals|rate|percent|share|rows?|records?|columns?|cuánt[ao]s?|cuant[ao]s?|filas?|registros?|columnas?|campos?|promedio|media|mediana|suma|porcentaje|tasa|conteo|contar)\b/i;

/** Non-map dashboard block kinds that must not stay trapped in map mode. */
const NON_MAP_BLOCK_PATTERN =
  /\b(heading|title|paragraph|callout|note|quote|divider|list|code|table|chart|graph|plot|bar|line|pie|scatter|area|card|t[ií]tulo|encabezado|p[aá]rrafo|nota|cita|lista|tabla|gr[aá]fico|tarjeta)\b/i;

/** Clear anaphoric follow-ups referring back to a prior offline map turn. */
const MAP_FOLLOW_UP_PATTERN =
  /\b(add|put|pin|embed|open|use|show|insert)\s+(it|that|this|the\s+first|the\s+second|that\s+one|this\s+one)\b|\b(añ[aá]del[oa]|agr[eé]gal[oa]|ponl[oa]|ins[eé]rtal[oa]|[aá]brel[oa]|mu[eé]stral[oa]|[uú]sal[oa])\b|^(yes|yeah|yep|sure|ok|okay|please|do\s+it|go\s+ahead|s[ií]|claro|vale|dale|por\s+favor)\b|^(for|el\s+de|la\s+de|para)\s+\S+/i;

/** Words that only a question about the data would use (English + Spanish). */
const DATA_PATTERN =
  /\b(how many|how much|total|totals|count|sum|average|mean|median|most|least|top|highest|lowest|trend|over time|per|by (day|week|month|year|state|county|country|region)|daily|weekly|monthly|yearly|compare|vs|versus|chart|graph|plot|table|show|list|which|when|where|rate|percent|share|change|growth|increase|decrease|rank|cuánt[ao]s?|cuant[ao]s?|promedio|media|mediana|suma|por (d[ií]a|semana|mes|año|ano|estado|regi[oó]n|pa[ií]s|municipio)|ayer|dame|mu[eé]strame|filas?|registros?|tendencia|compara|m[aá]ximo|m[ií]nimo)\b/i;

/** True when a message names a dashboard. */
export function namesDashboard(message: string): boolean {
  return DASHBOARD_PATTERN.test(message);
}

/**
 * True when a message asks for a map (English or Spanish) rather than an
 * ordinary row, table, or metric query that mentions a field named map.
 */
export function isOfflineMapRequest(message: string): boolean {
  if (!MAP_WORD_PATTERN.test(message)) {
    return false;
  }
  if (TABLE_OR_FIELD_MAP_PATTERN.test(message)) {
    return false;
  }
  if (EXPLICIT_MAP_INTENT_PATTERN.test(message)) {
    return true;
  }
  return !ROW_METRIC_QUERY_PATTERN.test(message);
}

/** True when a message uses ordinary data-analysis query words. */
export function isOfflineDataQueryMessage(message: string): boolean {
  return DATA_PATTERN.test(message) || ROW_METRIC_QUERY_PATTERN.test(message);
}

/**
 * True only for clear follow-ups to an immediately preceding offline map turn
 * (anaphoric add/confirm replies or short bare dataset choices), never for
 * fresh English/Spanish data questions or non-map dashboard block requests.
 */
export function isOfflineMapFollowUp(
  options: Readonly<{ message: string; datasetNames: readonly string[] }>,
): boolean {
  const text = options.message.trim();
  if (
    text === "" ||
    NON_MAP_BLOCK_PATTERN.test(text) ||
    isOfflineDataQueryMessage(text)
  ) {
    return false;
  }
  if (MAP_FOLLOW_UP_PATTERN.test(text)) {
    return true;
  }
  const words = text.split(/\s+/);
  if (words.length > 4 || text.includes("?")) {
    return false;
  }
  const lower = text.toLowerCase();
  return options.datasetNames.some((name) => {
    const stem = name.replace(/\.[a-z0-9]+$/i, "").toLowerCase();
    return stem.length > 2 && lower.includes(stem);
  });
}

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
