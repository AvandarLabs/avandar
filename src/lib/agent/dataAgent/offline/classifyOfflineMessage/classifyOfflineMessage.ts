import type { LocalLlm } from "@/lib/agent/localModels/LocalLlm";

/** Where an offline message goes: the data tools, or a plain reply. */
export type OfflineMessageRoute = "data" | "chat";

const ROUTER_PROMPT = `You sort messages sent to the assistant of a data app.
data: a question or request about the user's datasets: numbers, totals, trends, rankings, comparisons, charts, tables, or a follow-up that changes the previous answer ("now by week", "only Texas").
chat: anything else: a greeting, thanks, how to use the app, or general knowledge that is not in the datasets.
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
const DASHBOARD_PATTERN = /\b(dashboards?|tableros?|paneles?|panel)\b/i;

/** True when a message names a dashboard (English or Spanish). */
export function namesDashboard(message: string): boolean {
  return DASHBOARD_PATTERN.test(message);
}

/**
 * Signals a dashboard title/rename request (English or Spanish, including
 * unaccented Spanish) without matching ordinary data columns like "job title".
 */
const DASHBOARD_RENAME_PATTERN =
  /\b(rename|retitle|renombr\w*|nombra\w*|cambia(r)?\s+el\s+nombre|pon(le|erle)?\s+(de\s+)?t[ií]tul\w*)\b|\b(call|name|title)\s+(it|this|the\s+dashboard)\b|\b(set|change|give)\s+(the\s+|this\s+|its\s+)?(dashboard(?:'s)?\s+)?(title|name)\b|\bll[aá]m\w*\s+(lo|la|a\s+est[eo]|al\s+tablero|al\s+panel)\b/i;

/**
 * Signals a dashboard block placement or layout edit (including unsupported
 * multi-column or nested-card requests) without matching bare "columns".
 */
const DASHBOARD_LAYOUT_PATTERN =
  /\b(insert|ins[eé]rt(?:ar|a(?:d|n|me|le|lo|la|los|las)?|e(?:n|me|le|lo|la|los|las)?)|f[ií]j(?:ar|a(?:d|n|me|le|lo|la|los|las)?|e(?:n|me|le|lo|la|los|las)?))\b[^.?;]*\b(dashboard|panel|tablero|heading|note|block|chart|graph|table|card|content|text|at\s+the\s+top|at\s+the\s+bottom|encabezado|nota|bloque|gr[aá]fico|tabla|tarjeta|contenido|arriba|abajo)\b|(?<!\b(?:a|an|the|their|his|her|your|my|our)\s)\bpin\s+(?:this|that|the|a|an)\s+(?:new\s+)?(?:heading|note|block|chart|graph|table|card|content|text)\b|(?<!\b(?:a|an|the|their|his|her|your|my|our)\s)\bpin\s+(?:this|that|it)\b[^.?;]*\b(?:(?:to|on|onto)\s+(?:(?:the|this|that|my|our)\s+)?(?:dashboard|panel|tablero)|at\s+the\s+(?:top|bottom))\b|(?:^|[.!?;])\s*(?:please\s+)?pin\s+(?:the|a|an)\s+(?:[\p{L}\p{N}_-]+\s+){1,3}(?:heading|note|block|chart|graph|table|card|content|text)\s+(?:to|on|onto)\s+(?:(?:the|this|that|my|our)\s+)?(?:dashboard|panel|tablero)\b|(?:^|[.!?;])\s*(?:please\s+)?pin\s+(?:this|that|it|the|a|an)\b[^.?;]*?\b(?:to|on|onto)\b[^.?;]*\b(?:dashboard|panel|tablero)\b|\b(add|put|place)\s+(?:a|an|the|this|some)?\s*(?:new\s+)?(heading|section\s+heading|note|callout|paragraph|text|divider|quote|list|code|card|chart|graph|table|block|summary|kpi|metric)\b|\b(put|place|move)\s+(it|this|that)\s+(at\s+the\s+top|at\s+the\s+bottom|above|below|before|after)\b|\b((?:put|place|arrange|split|organize|lay\s*out)\b[^.?]*\b(?:(?:in|into)\s+two\s+columns?|side\s+by\s+side)|(?:show|display|make|m(?:ostr|u[eé]str)\w*|ver)\b(?=[^.?;]*\b(?:dashboard|panel|tablero|charts?|graphs?|cards?|blocks?|gr[aá]ficos?|tarjetas?|bloques?)\b)[^.?;]*\b(?:(?:in|into)\s+two\s+columns?|side\s+by\s+side|(?:en\s+)?dos\s+columnas?|lado\s+a\s+lado)|(?<!\b(?:show|display|make|m(?:ostr|u[eé]str)\w*|ver)\b[^.?;]*)side\s+by\s+side|inside\s+(?:a|the|this)\s+card|nested\s+(?:layout|block|card)|(?:pon\w*|coloc\w*|divid\w*|organiz\w*|distribuy\w*|acomod\w*)\b[^.?]*\b(?:en\s+)?dos\s+columnas?|(?<!\b(?:show|display|make|m(?:ostr|u[eé]str)\w*|ver)\b[^.?;]*)lado\s+a\s+lado|dentro\s+de\s+(?:una?\s+)?(?:tarjeta|card|columna))\b|\b(agreg\w*|a[nñ]ad\w*|coloc\w*|pon(?:er)?)\s+(?:un|una|el|la|este|esta)?\s*(encabezad\w*|nota|bloque|gr[aá]fic\w*|tabla|tarjet\w*|p[aá]rraf\w*|divisor|lista|c[oó]digo|cita|resumen|total)\b/iu;

/** True when a message looks like a dashboard edit rather than a data query. */
export function isDashboardEditRequest(message: string): boolean {
  return (
    DASHBOARD_RENAME_PATTERN.test(message) ||
    DASHBOARD_LAYOUT_PATTERN.test(message)
  );
}

/** Strips any conversation recap so routing reads only the latest question. */
export function extractLatestOfflineQuestion(question: string): string {
  if (!question.startsWith("Earlier in this conversation:\n")) {
    return question;
  }
  const splitAt = question.lastIndexOf("\n\n");
  return splitAt >= 0 ? question.slice(splitAt + 2).trim() : question;
}

/** Words that only a question about the data would use. */
const DATA_PATTERN =
  /\b(how many|how much|total|count|sum|average|mean|median|most|least|top|highest|lowest|trend|over time|per|by (day|week|month|year|state|county|country|region)|daily|weekly|monthly|yearly|compare|vs|versus|chart|graph|plot|table|show|list|which|when|where|rate|percent|share|change|growth|increase|decrease|rank)\b/i;

/**
 * Settles the clear cases without a model call: greetings, thanks, and
 * how-to questions are chat; a message using analysis words, naming a
 * dataset, or naming a dashboard is data. Returns undefined when only a
 * model can tell.
 */
export function routeOfflineMessageByRules(
  message: string,
  datasetNames: readonly string[],
): OfflineMessageRoute | undefined {
  const text = message.trim();
  if (CHAT_PATTERN.test(text)) {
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
