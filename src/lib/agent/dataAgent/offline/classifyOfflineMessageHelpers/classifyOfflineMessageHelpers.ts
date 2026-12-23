import { isNotEmpty } from "@avandar/utils";
import { quoteBlockText } from "$/agent/pageContext/agentBlockText";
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
const DASHBOARD_PATTERN =
  /(?<![\p{L}\p{N}_])(dashboards?|tableros?|paneles?)(?![\p{L}\p{N}_])/iu;

/** A standalone map word in English or Spanish (never `map_type`). */
const MAP_WORD_PATTERN = /(?<![\p{L}\p{N}_])(maps?|mapas?)(?![\p{L}\p{N}_])/iu;

/** Explicit visualization phrases ("on a map", "en un mapa", "as a map"). */
const VISUALIZE_ON_MAP_PATTERN =
  /(?<![\p{L}\p{N}_])(on\s+(a|the)\s+map|as\s+a\s+map|en\s+(un|el)\s+mapa|como\s+(un\s+)?mapa)(?![\p{L}\p{N}_])/iu;

/** Explicit table, column, attribute, or grouping mentions of a map field. */
const TABLE_OR_FIELD_MAP_PATTERN =
  /(?<![\p{L}\p{N}_])((tabla|columna|campo|table|column|field)\s+(de\s+)?(maps?|mapas?)|(maps?|mapas?)\s+(table|column|field|type|score|counts?|values?|status|id|code|name)|(by|per|group\s+by|grouped\s+by|por)\s+(maps?|mapas?))(?![\p{L}\p{N}_])/iu;

/** Explicit saved-map or map-action phrasing in English or Spanish. */
const EXPLICIT_MAP_INTENT_PATTERN =
  /(?<![\p{L}\p{N}_])(((a|the|this|that|saved|new|another)\s+maps?|maps?\s+of)|((un|el|este|ese|otro|nuevo)\s+mapa|los\s+mapas|mapas?\s+(de|guardados?))|((add|put|pin|embed|create|open|show|display|view|build|make)\s+(me\s+)?((a|the|this|that|saved|new|another|my|our)\s+)?(maps?|mapas?))|((añad\p{L}*|agreg\p{L}*|pon\p{L}*|crea\p{L}*|muestr\p{L}*|ver|abre|abrir|usar|usa)\s+((un|el|este|ese|otro|nuevo|los|las|mi|nuestro)\s+)?(mapas?)))(?![\p{L}\p{N}_])/iu;

/** Ordinary row, metric, or column queries in English or Spanish. */
const ROW_METRIC_QUERY_PATTERN =
  /(?<![\p{L}\p{N}_])(how many|how much|count|counts|sum|average|mean|median|total|totals|rate|percent|share|rows?|records?|columns?|cuánt[ao]s?|cuant[ao]s?|filas?|registros?|columnas?|campos?|promedio|media|mediana|suma|porcentaje|tasa|conteo|contar)(?![\p{L}\p{N}_])/iu;

/** Non-map dashboard block kinds that must not stay trapped in map mode. */
const NON_MAP_BLOCK_PATTERN =
  /(?<![\p{L}\p{N}_])(heading|title|paragraph|callout|note|quote|divider|list|code|table|chart|graph|plot|bar|line|pie|scatter|area|card|t[ií]tulo|encabezado|p[aá]rrafo|nota|cita|lista|tabla|gr[aá]fico|tarjeta)(?![\p{L}\p{N}_])/iu;

/** Bounded placeholder for a resolved dashboard mention in intent text. */
export const DASHBOARD_MENTION_PLACEHOLDER = "<dashboard-mention>";

/** Bounded placeholder for any non-dashboard or unresolved non-map mention. */
export const OTHER_MENTION_PLACEHOLDER = "<mention>";

/** Optional English dashboard destination clause on an anaphoric map reply. */
const ENGLISH_DASHBOARD_DEST_PATTERN =
  /\s+(?:to|on|onto|in|into)\s+(?:(?:my|the|this|that)\s+)?(?:<dashboard-mention>(?:\s+dashboards?)?|dashboards?(?:\s+[\p{L}\p{N}_'-]+){0,3}|(?:[\p{L}\p{N}_'-]+\s+){0,4}dashboards?)/iu;

/** Optional Spanish dashboard destination clause on an anaphoric map reply. */
const SPANISH_DASHBOARD_DEST_PATTERN =
  /\s+(?:(?:a|al|en|en\s+el|a\s+mi|en\s+mi|a\s+este|en\s+este)\s+(?:(?:panel|tablero)\s+)?<dashboard-mention>|(?:al|en\s+el|a\s+mi|en\s+mi|a\s+este|en\s+este)\s+(?:panel|tablero)(?:\s+(?:de\s+)?[\p{L}\p{N}_'-]+){0,4})/iu;

/** English anaphoric follow-ups referring to a prior map turn. */
const ENGLISH_MAP_FOLLOW_UP_PATTERN = new RegExp(
  `^(?:(?:yes|yeah|yep|sure|ok|okay|please)[,\\s]+)*(?:add|put|pin|embed|open|use|show|insert)\\s+(?:it|that|this|the\\s+(?:first|second|third)(?:\\s+one)?|that\\s+one|this\\s+one)(?:${ENGLISH_DASHBOARD_DEST_PATTERN.source})?(?:[,\\s]+please)?[\\s!.,?]*$`,
  "iu",
);

/** Spanish enclitic follow-ups referring to a prior map turn. */
const SPANISH_MAP_FOLLOW_UP_PATTERN = new RegExp(
  `^(?:(?:s[ií]|claro|vale|dale|ok|okay|por\\s+favor)[,\\s]+)*(?:añ[aá]del[oa]|agr[eé]gal[oa]|ponl[oa]|ins[eé]rtal[oa]|[aá]brel[oa]|mu[eé]stral[oa]|[uú]sal[oa])(?:${SPANISH_DASHBOARD_DEST_PATTERN.source})?(?:[,\\s]+por\\s+favor)?[\\s!.,?]*$`,
  "iu",
);

/** Standalone confirmations or ordinal picks referring to a prior map turn. */
const STANDALONE_CONFIRM_FOLLOW_UP_PATTERN =
  /^(?:yes|yeah|yep|sure|ok|okay|please|do\s+it|go\s+ahead|s[ií]|claro|vale|dale|por\s+favor)(?:[,\s]+(?:please|por\s+favor|the\s+(?:first|second|third)(?:\s+one)?|el\s+(?:primero|segundo|tercero)|la\s+(?:primera|segunda|tercera)|that\s+one|this\s+one|ese|esa|este|esta))?[\s!.,?]*$/iu;

/** Optional leading assent/politeness on a bare dataset selection reply. */
const SELECTION_LEADING_ASSENT_PATTERN =
  /^(?:(?:yes|yeah|yep|sure|ok|okay|please|s[ií]|claro|vale|dale|por\s+favor)[,\s]+)+/iu;

/** Optional trailing politeness on a bare dataset selection reply. */
const SELECTION_TRAILING_POLITENESS_PATTERN =
  /(?:[,\s]+(?:please|por\s+favor))+$/iu;

/** Bounded English/Spanish verb/preposition prefix on a dataset choice. */
const SELECTION_VERB_PREFIX_PATTERN =
  /^(?:use|pick|choose|select|for|from|with|usa|usar|elige|elegir|escoge|escoger|selecciona|seleccionar|con|de|para)\s+/iu;

/** Optional leading article on a dataset choice (never forced over names). */
const SELECTION_ARTICLE_PREFIX_PATTERN =
  /^(?:the|el|la|los|las)(?:\s+de)?\s+/iu;

/** Optional leading dataset noun on a dataset choice. */
const SELECTION_NOUN_PREFIX_PATTERN =
  /^(?:dataset(?:\s+de)?|conjunto\s+de\s+datos(?:\s+de)?)\s+/iu;

/** Optional trailing noun on a bounded dataset selection reply. */
const SELECTION_WRAPPER_SUFFIX_PATTERN = /\s+(?:dataset|one)$/iu;

function _normalizeDatasetLabel(value: string): string {
  return value
    .trim()
    .replace(/^["'`]+|["'`]+$/g, "")
    .toLowerCase()
    .replace(/[\s_-]+/g, " ");
}

function _addStrippedBoundary(options: {
  candidates: Set<string>;
  pattern: RegExp;
}): void {
  [...options.candidates].forEach((value) => {
    const stripped = value.replace(options.pattern, "").trim();
    if (stripped) {
      options.candidates.add(stripped);
    }
  });
}

function _datasetSelectionCandidates(text: string): string[] {
  const trimmed = text.trim();
  const unpunctuated = trimmed.replace(/[!.,\s]+$/g, "");
  const candidates = new Set<string>(
    [trimmed, unpunctuated].filter(isNotEmpty),
  );
  [
    SELECTION_LEADING_ASSENT_PATTERN,
    SELECTION_TRAILING_POLITENESS_PATTERN,
    SELECTION_VERB_PREFIX_PATTERN,
    SELECTION_ARTICLE_PREFIX_PATTERN,
    SELECTION_NOUN_PREFIX_PATTERN,
    SELECTION_WRAPPER_SUFFIX_PATTERN,
  ].forEach((pattern) => {
    _addStrippedBoundary({ candidates, pattern });
  });
  return [...candidates];
}

function _matchesDatasetMention(
  options: Readonly<{
    candidates: readonly string[];
    datasetNames: readonly string[];
  }>,
): boolean {
  const mentionTokens = new Set(
    options.datasetNames.map((name) => {
      return `@${quoteBlockText(name)}`;
    }),
  );
  return options.candidates.some((candidate) => {
    return mentionTokens.has(candidate);
  });
}

function _matchesDatasetNameOrStem(
  options: Readonly<{
    candidates: readonly string[];
    datasetNames: readonly string[];
  }>,
): boolean {
  const normalizedCandidates = new Set<string>(
    options.candidates.map(_normalizeDatasetLabel).filter(isNotEmpty),
  );
  return options.datasetNames.some((name) => {
    const normalizedName = _normalizeDatasetLabel(name);
    const normalizedStem = _normalizeDatasetLabel(
      name.replace(/\.[a-z0-9]+$/i, ""),
    );
    return (
      normalizedCandidates.has(normalizedName) ||
      (normalizedStem.length > 2 && normalizedCandidates.has(normalizedStem))
    );
  });
}

/** Words that only a question about the data would use (English + Spanish). */
const DATA_PATTERN =
  /(?<![\p{L}\p{N}_])(how many|how much|total|totals|count|sum|average|mean|median|most|least|top|highest|lowest|trend|over time|per|by (day|week|month|year|state|county|country|region)|daily|weekly|monthly|yearly|compare|vs|versus|chart|graph|plot|table|show|list|which|when|where|rate|percent|share|change|growth|increase|decrease|rank|cuánt[ao]s?|cuant[ao]s?|promedio|media|mediana|suma|por (d[ií]a|semana|mes|año|ano|estado|regi[oó]n|pa[ií]s|municipio)|ayer|dame|mu[eé]strame|filas?|registros?|tendencia|compara|m[aá]ximo|m[ií]nimo)(?![\p{L}\p{N}_])/iu;

/** True when a message names a dashboard. */
export function namesDashboard(message: string): boolean {
  return DASHBOARD_PATTERN.test(message);
}

/**
 * True when a message asks for a map rather than a data query. Called by
 * `routeOfflineMessageByRules` and `prepareOfflineQuestion`.
 */
export function isOfflineMapRequest(message: string): boolean {
  if (!MAP_WORD_PATTERN.test(message)) {
    return false;
  }
  if (VISUALIZE_ON_MAP_PATTERN.test(message)) {
    return true;
  }
  if (TABLE_OR_FIELD_MAP_PATTERN.test(message)) {
    return false;
  }
  if (EXPLICIT_MAP_INTENT_PATTERN.test(message)) {
    return true;
  }
  return !ROW_METRIC_QUERY_PATTERN.test(message);
}

/**
 * True when a message uses ordinary data-analysis query words. Called by
 * `isOfflineMapFollowUp`.
 */
export function isOfflineDataQueryMessage(message: string): boolean {
  return DATA_PATTERN.test(message) || ROW_METRIC_QUERY_PATTERN.test(message);
}

/**
 * Replaces resolved dataset mention chips with a neutral placeholder.
 * Called by `isOfflineMapFollowUp`, `routeOfflineMessageByRules`, and
 * `prepareOfflineQuestion`.
 */
export function stripKnownDatasetMentions(
  options: Readonly<{ text: string; datasetNames: readonly string[] }>,
): string {
  return options.datasetNames
    .reduce((result, name) => {
      return result
        .split(`@${quoteBlockText(name)}`)
        .join(` ${OTHER_MENTION_PLACEHOLDER} `);
    }, options.text)
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * True when a message continues the previous offline map turn. Called by
 * `prepareOfflineQuestion`.
 */
export function isOfflineMapFollowUp(
  options: Readonly<{
    message: string;
    datasetNames: readonly string[];
    intentText?: string;
    allowDatasetMention?: boolean;
  }>,
): boolean {
  const text = options.message.trim();
  if (text === "") {
    return false;
  }
  const textOutsideChips =
    options.intentText ??
    stripKnownDatasetMentions({ text, datasetNames: options.datasetNames });
  const canMatchDataset =
    options.allowDatasetMention !== false && !textOutsideChips.includes("?");
  const candidates = canMatchDataset ? _datasetSelectionCandidates(text) : [];
  if (
    canMatchDataset &&
    _matchesDatasetMention({ candidates, datasetNames: options.datasetNames })
  ) {
    return true;
  }
  if (NON_MAP_BLOCK_PATTERN.test(textOutsideChips)) {
    return false;
  }
  const followUpText = textOutsideChips.replace(/\s+/g, " ").trim();
  if (
    ENGLISH_MAP_FOLLOW_UP_PATTERN.test(followUpText) ||
    SPANISH_MAP_FOLLOW_UP_PATTERN.test(followUpText) ||
    STANDALONE_CONFIRM_FOLLOW_UP_PATTERN.test(followUpText)
  ) {
    return true;
  }
  if (isOfflineDataQueryMessage(textOutsideChips) || !canMatchDataset) {
    return false;
  }
  return _matchesDatasetNameOrStem({
    candidates,
    datasetNames: options.datasetNames,
  });
}

/**
 * Settles the clear cases without a model call: greetings, thanks, map
 * requests, and how-to questions are chat; a message using analysis words,
 * naming a dataset, or naming a dashboard is data. Returns undefined when
 * only a model can tell.
 */
export function routeOfflineMessageByRules(
  options: Readonly<{
    message: string;
    datasetNames: readonly string[];
    intentText?: string;
  }>,
): OfflineMessageRoute | undefined {
  const { message, datasetNames, intentText } = options;
  const text = message.trim();
  const intent = (
    intentText ?? stripKnownDatasetMentions({ text, datasetNames })
  ).trim();
  if (CHAT_PATTERN.test(text) || isOfflineMapRequest(intent)) {
    return "chat";
  }
  if (namesDashboard(intent)) {
    return "data";
  }
  const namesDataset = datasetNames.some((name) => {
    const stem = name.replace(/\.[a-z0-9]+$/i, "").toLowerCase();
    return (
      (stem.length > 2 && text.toLowerCase().includes(stem)) ||
      text.includes(`@${quoteBlockText(name)}`)
    );
  });
  return DATA_PATTERN.test(intent) || namesDataset ? "data" : undefined;
}

type ClassifyOfflineMessageOptions = {
  modelId: string;
  message: string;
  datasetNames: readonly string[];
  intentText?: string;
  previousMessage?: string;
};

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
  options: Readonly<ClassifyOfflineMessageOptions>,
): Promise<OfflineMessageRoute> {
  const byRules = routeOfflineMessageByRules({
    message: options.message,
    datasetNames: options.datasetNames,
    intentText: options.intentText,
  });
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
