import { quoteBlockText } from "$/agent/pageContext/agentBlockText";
import {
  getDatasetSelectionCandidates,
  matchesDatasetMention,
  matchesDatasetNameOrStem,
} from "@/lib/agent/dataAgent/offline/classifyOfflineMessageHelpers/datasetSelectionHelpers";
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
  /(?<![\p{L}\p{N}_])(dashboards?|tableros?|paneles?|panel)(?![\p{L}\p{N}_])/iu;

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

const WORD_END = "(?![\\p{L}\\p{N}_])";
const WORD_CHAR = "[\\p{L}\\p{N}_'-]";

/** Separates words in a phrase, stopping at sentence ends and quotes. */
const WORD_GAP = "[^\\p{L}\\p{N}_'.!?;\"“”-]+";
const MAP_WORD = `(?:maps?|mapas?)${WORD_END}`;
const ARTICLE =
  "(?:the|an?|this|that|my|our|your|el|la|los|las|una?|est[ea]|es[ea]|mi|nuestr[oa])";

/** Words that place a block beside a map ("under the map"). */
const PLACEMENT_WORD =
  "(?:above|below|before|after|under|underneath|beneath|beside|next|near|between|over|arriba|abajo|debajo|encima|bajo|junto|entre|antes|despu[eé]s)";

/**
 * Where a map's name cannot continue. Spanish articles count only right before
 * "mapa", because place names use them too ("Los Angeles map").
 */
const MAP_NAME_STOP = [
  `(?:the|this|that|these|those|my|our|your|titled|named|called|label+ed|saying|titulad[oa]|llamad[oa])${WORD_END}`,
  `${PLACEMENT_WORD}${WORD_GAP}${MAP_WORD}`,
  `(?:del|al|el|los|las|un|este|ese|mi|nuestro)${WORD_GAP}(?:${WORD_CHAR}+${WORD_GAP})?mapas?${WORD_END}`,
].join("|");

/** One word of a map's name, including "PM2.5", "St.", and "in the Bronx". */
const MAP_NAME_WORD = `(?:in${WORD_GAP}the${WORD_GAP}(?!${MAP_WORD})|(?!${MAP_NAME_STOP})(?:(?:\\p{L}{1,2}\\.)+|${WORD_CHAR}+(?:\\.${WORD_CHAR}+)*)${WORD_GAP})`;

/** The rest of a map's name after a block word ("group density map"). */
const REST_OF_MAP_NAME = `(?!(?:${PLACEMENT_WORD}|al)${WORD_END})${MAP_NAME_WORD}{0,12}${MAP_WORD}`;

/** "with the", "of my": the block holds or describes the map that follows. */
const MAP_HOLDER = `(?:(?:with|containing|showing|displaying|holding|for|of|about|in|and|con|para|de|y)${WORD_GAP}${ARTICLE}|del)${WORD_GAP}`;

/**
 * Signals adding a block other than a map, such as a heading, even when the
 * message also names a map ("add a heading above the map"). A block word that
 * belongs to a map's name does not count ("add the block group map").
 */
const ADD_NON_MAP_BLOCK_PATTERN = new RegExp(
  `(?<![\\p{L}\\p{N}_])(?:add|put|place|insert|pin|agr[eé]g\\p{L}*|a[nñ][aá]d\\p{L}*|coloc\\p{L}*|pon\\p{L}*|ins[eé]rt\\p{L}*|f[ií]j\\p{L}*)\\s+(?:(?!(?:maps?|mapas?)(?!\\p{L}))${WORD_CHAR}+\\s+){0,3}?(?:heading|callout|note|paragraph|text|quote|divider|list|chart|graph|table|encabezad\\p{L}*|nota|p[aá]rrafo|texto|cita|lista|tabla|gr[aá]fic\\p{L}*|code(?!${WORD_CHAR}*${WORD_GAP}${REST_OF_MAP_NAME})|(?:card|block|summary|kpi|metric|bloque|tarjet\\p{L}*|divisor|c[oó]digo|resumen|total)${WORD_END}(?!${WORD_CHAR}*${WORD_GAP}(?:${MAP_HOLDER})?${REST_OF_MAP_NAME}))${WORD_END}`,
  "iu",
);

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

/** Words that only a question about the data would use (English + Spanish). */
const DATA_PATTERN =
  /(?<![\p{L}\p{N}_])(how many|how much|total|totals|count|sum|average|mean|median|most|least|top|highest|lowest|trend|over time|per|by (day|week|month|year|state|county|country|region)|daily|weekly|monthly|yearly|compare|vs|versus|chart|graph|plot|table|show|list|which|when|where|rate|percent|share|change|growth|increase|decrease|rank|cuánt[ao]s?|cuant[ao]s?|promedio|media|mediana|suma|por (d[ií]a|semana|mes|año|ano|estado|regi[oó]n|pa[ií]s|municipio)|ayer|dame|mu[eé]strame|filas?|registros?|tendencia|compara|m[aá]ximo|m[ií]nimo)(?![\p{L}\p{N}_])/iu;

/** True when a message names a dashboard (English or Spanish). */
export function namesDashboard(message: string): boolean {
  return DASHBOARD_PATTERN.test(message);
}

/** True when a message looks like a dashboard edit rather than a data query. */
export function isDashboardEditRequest(message: string): boolean {
  return (
    DASHBOARD_RENAME_PATTERN.test(message) ||
    DASHBOARD_LAYOUT_PATTERN.test(message)
  );
}

/** Strips any conversation recap so routing reads only the latest question. */
export function getLatestQuestionFromPrompt(question: string): string {
  if (!question.startsWith("Earlier in this conversation:\n")) {
    return question;
  }
  const splitAt = question.lastIndexOf("\n\n");
  return splitAt >= 0 ? question.slice(splitAt + 2).trim() : question;
}

/**
 * True when a dashboard message is about the title or a block that is not a
 * map, even if it also names a map. Offline chat can make those edits, so
 * `prepareOfflineQuestion` does not treat them as map requests.
 */
export function isNonMapDashboardEdit(message: string): boolean {
  return (
    DASHBOARD_RENAME_PATTERN.test(message) ||
    (ADD_NON_MAP_BLOCK_PATTERN.test(message) &&
      !VISUALIZE_ON_MAP_PATTERN.test(message))
  );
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
  const candidates = canMatchDataset ? getDatasetSelectionCandidates(text) : [];
  if (
    canMatchDataset &&
    matchesDatasetMention({ candidates, datasetNames: options.datasetNames })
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
  return matchesDatasetNameOrStem({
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
