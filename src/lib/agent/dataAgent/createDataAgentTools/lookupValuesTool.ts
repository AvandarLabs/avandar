import { isDefined } from "@avandar/utils";
import { quoteSqlIdentifier } from "@avandar/utils/sql";
import { LOOKUP_VALUES_TOOL } from "$/agent/dataAgent/dataAgentTools";
import { ColumnCodes } from "$/models/dataDictionaries/ColumnCodes/ColumnCodes";
import { DiscoveryCandidateValues } from "@/components/ChatPanel/ClarificationCard/DiscoveryCandidateValues/DiscoveryCandidateValues";
import { buildCandidateLookupSqlFromDiscovery } from "@/components/ChatPanel/PendingClarificationBlock/buildCandidateLookupSqlFromDiscovery/buildCandidateLookupSqlFromDiscovery";
import { DEFERRED_ANSWER_TEXT } from "@/lib/agent/dataAgent/createDataAgentTools/askUserTool";
import {
  describeCodeListMatches,
  describeMatches,
  findColumnCodes,
  readPlaceholder,
} from "@/lib/agent/dataAgent/createDataAgentTools/lookupValuesMatches";
import { createStoppableHost } from "@/lib/agent/dataAgent/createStoppableHost/createStoppableHost";
import type { DataAgentDataset } from "$/agent/dataAgent/buildDataAgentSystemPrompt";
import type { SqlTableAlias } from "$/models/chat/SqlTableAlias/SqlTableAlias";
import type { LookupMatch } from "@/lib/agent/dataAgent/createDataAgentTools/lookupValuesMatches";
import type { DataAgentHost } from "@/lib/agent/dataAgent/DataAgentHost";
import type { DataAgentRunState } from "@/lib/agent/dataAgent/DataAgentRunState";
import type { AgentTool, AgentToolResult } from "@earendil-works/pi-agent-core";

const MAX_LISTED_VALUES = 100;

type LookupContext = Readonly<{
  host: DataAgentHost;
  state: DataAgentRunState;
  tableName: string;
  column: string;
  /** The column's code list, when a dictionary is attached to it. */
  codes: ColumnCodes.Context | undefined;
}>;

/**
 * The code a named value stands for in the column's code list, when the
 * value or one of its forms is a label or accepted spelling there.
 */
function _findCodeListMatch({
  context,
  value,
}: Readonly<{
  context: LookupContext;
  value: Readonly<{ named: string; forms: readonly string[] }>;
}>): LookupMatch | undefined {
  const { codes } = context;
  if (codes?.direction !== "decode") {
    return undefined;
  }
  const pair = [value.named, ...value.forms]
    .map((text) => {
      return ColumnCodes.findPairByLabel(codes, text);
    })
    .find(isDefined);
  return pair
    ? { named: value.named, storedValue: pair.code, codeLabel: pair.label }
    : undefined;
}

/**
 * How a value is stored. A page placeholder the host holds (`<value 1>`)
 * is already the stored value as far as the model knows, so it matches
 * itself without a query: a lookup would compare its value in lower case,
 * miss a mixed-case value, and could tell the model what it stands for.
 */
async function _findStoredValue({
  context,
  value,
}: Readonly<{
  context: LookupContext;
  value: Readonly<{ named: string; forms: readonly string[] }>;
}>): Promise<LookupMatch> {
  const placeholder = readPlaceholder(value);
  if (placeholder && context.host.isHeldPlaceholder?.(placeholder)) {
    return { named: placeholder, storedValue: placeholder };
  }
  const codeListMatch = _findCodeListMatch({ context, value });
  if (codeListMatch) {
    return codeListMatch;
  }
  const candidateValues = [value.named, ...value.forms];
  const sql = buildCandidateLookupSqlFromDiscovery({
    discoveryQuery: `SELECT DISTINCT ${quoteSqlIdentifier(context.column)} FROM ${quoteSqlIdentifier(context.tableName)}`,
    column: context.column,
    candidateValues,
  });
  const matches = sql ? await context.host.readColumnValues(sql) : [];
  return {
    named: value.named,
    storedValue: Array.isArray(matches)
      ? DiscoveryCandidateValues.getUniqueMatch({
          candidateValues,
          discoveredValues: matches,
        })
      : undefined,
  };
}

function _buildListQuery(context: LookupContext): string {
  const column = quoteSqlIdentifier(context.column);
  return `SELECT DISTINCT ${column} FROM ${quoteSqlIdentifier(context.tableName)} WHERE ${column} IS NOT NULL ORDER BY 1 LIMIT ${MAX_LISTED_VALUES}`;
}

async function _listValues({
  context,
  listQuery,
}: Readonly<{
  context: LookupContext;
  listQuery: string;
}>): Promise<string[]> {
  const values = await context.host.readColumnValues(listQuery);
  return Array.isArray(values) ? values : [];
}

async function _onResolvedUserPick({
  context,
  answer,
  question,
}: Readonly<{
  context: LookupContext;
  answer: Extract<
    Awaited<ReturnType<DataAgentHost["askUser"]>>,
    { kind: "picked" | "typed" }
  >;
  question: string;
}>): Promise<string> {
  const picked = answer.kind === "picked" ? [...answer.values] : [];
  const isApproved = await context.host.approveValuesForModel({
    values: picked,
    reason: "picked_lookup",
  });
  if (context.host.isTurnActive?.() === false) {
    return "";
  }
  if (!isApproved) {
    return "The user would not share the picked values. Explain how to filter for them in the Data Explorer.";
  }
  context.state.valuesSentToModel.push(...picked);
  const text =
    answer.kind === "typed"
      ? answer.text
      : picked
          .map((value) => {
            return `"${value}"`;
          })
          .join(", ");
  context.state.questions.push({
    kind: "values",
    question,
    answer: text,
    isAutomatic: false,
  });
  return answer.kind === "typed"
    ? `The user wrote: ${text}`
    : `The user picked: ${text}`;
}

/** Shows the card for values the device could not match on its own. */
async function _askUserToPick({
  context,
  unmatched,
  question,
}: Readonly<{
  context: LookupContext;
  unmatched: readonly LookupMatch[];
  question: string;
}>): Promise<string> {
  const listQuery = _buildListQuery(context);
  const answer = await context.host.askUser({
    question,
    options: await _listValues({ context, listQuery }),
    isMulti: unmatched.length > 1,
    kind: "values",
    lookup: {
      listQuery,
      column: context.column,
      candidateValues: unmatched.map((lookup) => {
        return lookup.named;
      }),
    },
  });
  if (answer.kind === "deferred") {
    context.state.questions.push({
      kind: "values",
      question,
      answer: "(on screen)",
      isAutomatic: false,
    });
    context.state.isWaitingForUser = true;
    context.state.hasTerminatedTurn = true;
    return DEFERRED_ANSWER_TEXT;
  }
  if (answer.kind === "dismissed") {
    context.state.questions.push({
      kind: "values",
      question,
      answer: "(dismissed)",
      isAutomatic: false,
    });
    return "The user dismissed the lookup. Do not filter on those values; say so in the summary.";
  }
  return _onResolvedUserPick({ context, answer, question });
}

/**
 * The tool's error result when a value names a page placeholder the host
 * does not hold, so the model fixes it instead of the user seeing a card.
 * Undefined for a host without placeholders.
 */
function _getUnknownPlaceholderResult({
  context,
  values,
}: Readonly<{
  context: LookupContext;
  values: ReadonlyArray<{ named: string; forms: readonly string[] }>;
}>): AgentToolResult<undefined> | undefined {
  const { isHeldPlaceholder } = context.host;
  const unknown = isHeldPlaceholder
    ? values.map(readPlaceholder).find((placeholder) => {
        return placeholder !== undefined && !isHeldPlaceholder(placeholder);
      })
    : undefined;
  return unknown === undefined
    ? undefined
    : {
        content: [
          {
            type: "text",
            text: `${unknown} is an unknown placeholder: use only the placeholders shown on the page.`,
          },
        ],
        details: undefined,
        isError: true,
      };
}

/**
 * Reports the values found by searching the data, once the host approves
 * sending them to the model, and records them as an automatic answer.
 */
async function _reportDataMatches({
  context,
  matched,
  question,
}: Readonly<{
  context: LookupContext;
  matched: readonly LookupMatch[];
  question: string;
}>): Promise<string[]> {
  if (matched.length === 0) {
    return [];
  }
  const matchedValues = matched.map((lookup) => {
    return lookup.storedValue!;
  });
  const isApproved = await context.host.approveValuesForModel({
    values: matchedValues,
    reason: "matched_lookup",
  });
  if (!isApproved || context.host.isTurnActive?.() === false) {
    return [];
  }
  context.state.valuesSentToModel.push(...matchedValues);
  context.state.questions.push({
    kind: "values",
    question,
    answer: matchedValues.join(", "),
    isAutomatic: true,
  });
  return [
    `${describeMatches(matched)} (matched automatically; use only if it means exactly what the user named).`,
  ];
}

/**
 * The result lines for each looked-up value: codes from the column's code
 * list, values found in the data, and a card for the values still unmatched.
 */
async function _buildLookupParts({
  context,
  lookups,
  question,
}: Readonly<{
  context: LookupContext;
  lookups: readonly LookupMatch[];
  question: string;
}>): Promise<string[]> {
  const fromCodeList = lookups.filter((lookup) => {
    return lookup.codeLabel !== undefined;
  });
  const fromData = lookups.filter((lookup) => {
    return lookup.storedValue !== undefined && lookup.codeLabel === undefined;
  });
  const unmatched = lookups.filter((lookup) => {
    return lookup.storedValue === undefined;
  });
  const parts = [
    ...describeCodeListMatches(fromCodeList),
    ...(await _reportDataMatches({ context, matched: fromData, question })),
  ];
  if (context.host.isTurnActive?.() === false) {
    return parts;
  }
  if (unmatched.length > 0) {
    parts.push(await _askUserToPick({ context, unmatched, question }));
  }
  return parts;
}

async function _execute({
  context,
  params,
}: Readonly<{
  context: LookupContext;
  params: Readonly<{
    values: ReadonlyArray<{ named: string; forms: readonly string[] }>;
    question: string;
  }>;
}>): Promise<AgentToolResult<undefined>> {
  const placeholderError = _getUnknownPlaceholderResult({
    context,
    values: params.values,
  });
  if (placeholderError) {
    return placeholderError;
  }
  const lookups = await Promise.all(
    params.values.map((value) => {
      return _findStoredValue({ context, value });
    }),
  );
  const parts = await _buildLookupParts({
    context,
    lookups,
    question: params.question,
  });
  return {
    content: [
      { type: "text", text: parts.join("\n") || "No matching values." },
    ],
    details: undefined,
    terminate: context.state.isWaitingForUser,
  };
}

/**
 * The tool that finds how values the user named are stored. It runs on the
 * device: a label in the column's code list answers with its code, an
 * exact match (ignoring case and spaces) answers on its own, and anything
 * else shows the user a card of stored values to pick from. Only matched or
 * picked values reach the model.
 */
export function createLookupValuesTool(
  options: Readonly<{
    host: DataAgentHost;
    aliases: readonly SqlTableAlias.T[];
    /** The datasets under DATASETS, whose columns may carry code lists. */
    datasets: readonly DataAgentDataset[];
    state: DataAgentRunState;
  }>,
): AgentTool<typeof LOOKUP_VALUES_TOOL.parameters> {
  return {
    ...LOOKUP_VALUES_TOOL,
    executionMode: "sequential",
    execute: async (_toolCallId, params, signal) => {
      if (options.state.hasTerminatedTurn) {
        return {
          content: [{ type: "text", text: "Skipped: turn already completed." }],
          details: undefined,
          terminate: true,
        };
      }
      const alias = options.aliases.find((entry) => {
        return entry.alias === params.table;
      });
      if (!alias) {
        throw new Error(
          `Unknown table alias "${params.table}". Use one of the aliases under DATASETS.`,
        );
      }
      return await _execute({
        context: {
          host: createStoppableHost({ host: options.host, signal }),
          state: options.state,
          tableName: alias.tableName,
          column: params.column,
          codes: findColumnCodes({
            datasets: options.datasets,
            alias,
            columnName: params.column,
          }),
        },
        params,
      });
    },
  };
}
