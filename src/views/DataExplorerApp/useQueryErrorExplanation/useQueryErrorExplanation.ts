import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { QueryErrorKind } from "@/lib/sql/QueryErrorKind/QueryErrorKind";
import { OFFLINE_UNCACHED_MESSAGE } from "@/views/DataExplorerApp/formatOfflineQueryError/formatOfflineQueryError";
import type { QueryErrorKindT } from "@/lib/sql/QueryErrorKind/QueryErrorKind";
import type { I18n, MessageDescriptor } from "@lingui/core";

/**
 * Copy for query failures whose sentence does not interpolate a name from
 * the classified error.
 */
const STATIC_QUERY_ERROR_MESSAGES: Readonly<
  Record<
    Exclude<QueryErrorKindT["kind"], "missing_column" | "missing_function">,
    MessageDescriptor
  >
> = {
  missing_table: msg`This query uses a dataset that isn't in this workspace or hasn't finished loading.`,
  mismatched_values: msg`This query treats one kind of value as another, such as text as a number or a date, so it couldn't run.`,
  grouping: msg`This query mixes totals with individual rows in a way that can't be calculated.`,
  syntax: msg`This query isn't written correctly, so it couldn't be read.`,
  blocked: msg`Avandar couldn't confirm that this query only reads your datasets, so it didn't run it.`,
  out_of_memory: msg`This query needs more memory than your browser has available. Try a narrower question, such as a shorter date range or fewer places.`,
  cancelled: msg`This query was stopped before it finished.`,
  cyclic_dataset: msg`This query reads a dataset that is built from itself. Change that dataset's SQL so it no longer reads its own rows.`,
  unknown: msg`Something went wrong while running this query.`,
};

/**
 * The plain-language sentence for a classified query failure, in the active
 * locale. Called by `useQueryErrorExplanation`. The names are destructured
 * because Lingui builds each message ID from the interpolated variable's name.
 */
function _explainQueryErrorKind(
  options: Readonly<{
    i18n: I18n;
    errorKind: QueryErrorKindT;
  }>,
): string {
  const { i18n, errorKind } = options;
  if (errorKind.kind === "missing_column") {
    const { columnName } = errorKind;
    return i18n._(
      msg`This query uses a column named "${columnName}" that isn't in the data.`,
    );
  }
  if (errorKind.kind === "missing_function") {
    const { functionName } = errorKind;
    return i18n._(
      msg`This query uses a function, ${functionName}, that the query engine doesn't support.`,
    );
  }
  return i18n._(STATIC_QUERY_ERROR_MESSAGES[errorKind.kind]);
}

/**
 * Turns a failed query's raw error message into one plain-language sentence
 * a user can act on, for example the Data Explorer's error alert or the
 * chat's "That query failed" banner. Undefined when there is no error.
 */
export function useQueryErrorExplanation(
  message: string | undefined,
): string | undefined {
  const { i18n } = useLingui();
  if (message === undefined) {
    return undefined;
  }
  // The offline message is already written for users.
  if (message === OFFLINE_UNCACHED_MESSAGE) {
    return message;
  }
  return _explainQueryErrorKind({
    i18n,
    errorKind: QueryErrorKind.fromMessage(message),
  });
}
