import { SqlTableAlias } from "$/models/chat/SqlTableAlias/SqlTableAlias.ts";
import type { ChatClarifyRequest } from "$/types/chat.types.ts";
import type { ParsedAttempt } from "@sbfn/chat/PostChatMessages/parsing/parseOpenRouterResponse.ts";

function _applySqlTableAliasesToClarification({
  clarification,
  aliases,
}: {
  clarification: ChatClarifyRequest | undefined;
  aliases: readonly SqlTableAlias.T[];
}): ChatClarifyRequest | undefined {
  if (clarification?.responseShape.kind !== "discovery") {
    return clarification;
  }
  return {
    ...clarification,
    responseShape: {
      ...clarification.responseShape,
      query: SqlTableAlias.applyToSql(
        clarification.responseShape.query,
        aliases,
      ),
    },
  };
}

/**
 * Swaps the short table aliases the model wrote (t0, t1) for the names the app
 * runs, in every query a parsed response holds. Called by
 * `parseOpenRouterResponse`.
 */
export function applySqlTableAliasesToParsedAttempt({
  parsed,
  datasets,
  concepts,
}: {
  parsed: ParsedAttempt;
  datasets: ReadonlyArray<{ id: string; name: string }>;
  concepts: ReadonlyArray<{ id: string; name: string }>;
}): ParsedAttempt {
  if (datasets.length === 0 && concepts.length === 0) {
    return parsed;
  }
  const aliases = SqlTableAlias.fromSchema({ datasets, concepts });
  const generatedSql = parsed.generatedSql
    ? {
        ...parsed.generatedSql,
        sql: SqlTableAlias.applyToSql(parsed.generatedSql.sql, aliases),
      }
    : undefined;
  const clarification = _applySqlTableAliasesToClarification({
    clarification: parsed.clarification,
    aliases,
  });
  const dashboardBlock =
    parsed.dashboardBlock?.kind === "DataViz"
      ? {
          ...parsed.dashboardBlock,
          sql: SqlTableAlias.applyToSql(parsed.dashboardBlock.sql, aliases),
        }
      : parsed.dashboardBlock;
  return { ...parsed, generatedSql, clarification, dashboardBlock };
}
