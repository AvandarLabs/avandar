import { mapDashboardBlockText } from "$/agent/dashboardBlocks/DashboardBlockFields";
import { parseChatTitle } from "$/agent/dashboardBlocks/DashboardEditFields";
import {
  EARLIER_VALUE_TEXT,
  hideEarlierDashboardRefs,
} from "@/lib/agent/dataAgent/pagePrivacy/hideEarlierPlaceholders/hideEarlierPlaceholders";
import { PLACEHOLDER_LIKE } from "@/lib/agent/dataAgent/pagePrivacy/SqlPlaceholderVault";
import type {
  DataAgentHost,
  DataAgentQueryOutcome,
} from "@/lib/agent/dataAgent/DataAgentHost";
import type { SqlPlaceholderVault } from "@/lib/agent/dataAgent/pagePrivacy/SqlPlaceholderVault";

const EVERY_PLACEHOLDER_LIKE = new RegExp(PLACEHOLDER_LIKE.source, "gi");

type DashboardAliasTextResolver = (text: string) => {
  text: string;
  unresolved: boolean;
};

function _restoreDashboardText(options: {
  text: string;
  vault: SqlPlaceholderVault;
  resolveDashboardAliasText: DashboardAliasTextResolver | undefined;
}): { text: string; unresolved: boolean } {
  const text = options.vault.unmaskText(options.text);
  return (
    options.resolveDashboardAliasText?.(text) ?? {
      text,
      unresolved:
        hideEarlierDashboardRefs(text) !== text ||
        text.includes("[earlier dashboard]"),
    }
  );
}

function _hasUnresolvedPlaceholder(options: {
  text: string;
  vault: SqlPlaceholderVault;
}): boolean {
  const { text, vault } = options;
  if (text.includes(EARLIER_VALUE_TEXT)) {
    return true;
  }
  const matches = text.match(EVERY_PLACEHOLDER_LIKE);
  if (!matches) {
    return false;
  }
  return matches.some((token) => {
    return !vault.isHeldPlaceholder(token);
  });
}

/**
 * A query's outcome as the model may read it: held values in column names
 * (DuckDB names an unaliased expression after its SQL, restored values
 * included), preview cells, and errors become their placeholders.
 */
function _maskOutcome({
  outcome,
  vault,
}: {
  outcome: DataAgentQueryOutcome;
  vault: SqlPlaceholderVault;
}): DataAgentQueryOutcome {
  if (outcome.kind === "failed") {
    return { ...outcome, error: vault.maskResultText(outcome.error) };
  }
  const columns = outcome.columns.map((column) => {
    return { ...column, name: vault.maskResultText(column.name) };
  });
  const previewRows = outcome.previewRows?.map((row) => {
    return row.map((cell) => {
      return typeof cell === "string" ? vault.maskResultText(cell) : cell;
    });
  });
  return {
    ...outcome,
    columns,
    ...(previewRows === undefined ? {} : { previewRows }),
  };
}

const EARLIER_VALUE_SQL_ERROR =
  "SQL cannot contain [earlier value] markers; ask the user or use a current placeholder.";

function _getSqlPlaceholderError(options: {
  sql: string;
  vault: SqlPlaceholderVault;
}): string | undefined {
  if (options.sql.includes(EARLIER_VALUE_TEXT)) {
    return EARLIER_VALUE_SQL_ERROR;
  }
  return options.vault.getPlaceholderError(options.sql);
}

/** The host's chart check, with placeholders restored and the result masked. */
function _restoringCheckQuery({
  checkQuery,
  vault,
}: {
  checkQuery: NonNullable<DataAgentHost["checkQuery"]>;
  vault: SqlPlaceholderVault;
}): NonNullable<DataAgentHost["checkQuery"]> {
  return async (sql) => {
    const problem = _getSqlPlaceholderError({ sql, vault });
    if (problem !== undefined) {
      return { kind: "failed", error: problem };
    }
    return _maskOutcome({
      outcome: await checkQuery(vault.restore(sql)),
      vault,
    });
  };
}

/**
 * The host's dashboard add, with the dashboard name and every string the
 * block shows restored, and its SQL restored, so the user sees and saves
 * real values. Nothing restored here goes back to the model.
 */
function _restoringAddDashboardBlock({
  addDashboardBlock,
  vault,
  resolveDashboardAliasText,
}: {
  addDashboardBlock: NonNullable<DataAgentHost["addDashboardBlock"]>;
  vault: SqlPlaceholderVault;
  resolveDashboardAliasText: DashboardAliasTextResolver | undefined;
}): NonNullable<DataAgentHost["addDashboardBlock"]> {
  return async (request) => {
    let hasInvalidPlaceholder = _hasUnresolvedPlaceholder({
      text: request.dashboard,
      vault,
    });
    const restoredBlock = mapDashboardBlockText(request.block, {
      mapSql: (sql) => {
        if (_getSqlPlaceholderError({ sql, vault }) !== undefined) {
          hasInvalidPlaceholder = true;
        }
        return vault.restore(sql);
      },
      mapText: (text) => {
        if (_hasUnresolvedPlaceholder({ text, vault })) {
          hasInvalidPlaceholder = true;
        }
        const restored = _restoreDashboardText({
          text,
          vault,
          resolveDashboardAliasText,
        });
        hasInvalidPlaceholder ||= restored.unresolved;
        return restored.text;
      },
    });
    if (hasInvalidPlaceholder) {
      return { kind: "invalid" };
    }
    return addDashboardBlock({
      ...request,
      dashboard: vault.unmaskText(request.dashboard),
      block: restoredBlock,
    });
  };
}

function _restoringRenameDashboard({
  renameDashboard,
  vault,
  resolveDashboardAliasText,
}: {
  renameDashboard: NonNullable<DataAgentHost["renameDashboard"]>;
  vault: SqlPlaceholderVault;
  resolveDashboardAliasText: DashboardAliasTextResolver | undefined;
}): NonNullable<DataAgentHost["renameDashboard"]> {
  return async (request) => {
    if (
      _hasUnresolvedPlaceholder({ text: request.dashboard, vault }) ||
      _hasUnresolvedPlaceholder({ text: request.title, vault })
    ) {
      return { kind: "invalid" };
    }
    const unmaskedTitle = vault.unmaskText(request.title);
    if (
      hideEarlierDashboardRefs(unmaskedTitle.trim()) === "[earlier dashboard]"
    ) {
      return { kind: "invalid" };
    }
    const restored = _restoreDashboardText({
      text: request.title,
      vault,
      resolveDashboardAliasText,
    });
    const restoredTitle = restored.unresolved
      ? undefined
      : parseChatTitle(restored.text);
    if (!restoredTitle) {
      return { kind: "invalid" };
    }
    return renameDashboard({
      dashboard: vault.unmaskText(request.dashboard),
      title: restoredTitle,
    });
  };
}

/**
 * The host's query run: placeholders in the SQL restored, the summary the
 * user may read shown with real values, and the outcome masked for the
 * model. A summary with an unknown placeholder keeps it as written.
 */
function _restoringShowQuery({
  showQuery,
  vault,
}: {
  showQuery: DataAgentHost["showQuery"];
  vault: SqlPlaceholderVault;
}): DataAgentHost["showQuery"] {
  return async (request) => {
    const problem = _getSqlPlaceholderError({ sql: request.sql, vault });
    if (problem !== undefined) {
      return { kind: "failed", error: problem };
    }
    const outcome = await showQuery({
      ...request,
      sql: vault.restore(request.sql),
      summary: vault.unmaskText(request.summary),
    });
    return _maskOutcome({ outcome, vault });
  };
}

/**
 * The host's question card with the question's placeholders shown as their
 * values, and each option's label too. The options themselves stay as the
 * model wrote them: the one the user picks is posted back to the model as
 * their next message, which must never carry a held value. Labels are added
 * only when one differs from its option.
 */
function _restoringAskUser({
  askUser,
  vault,
}: {
  askUser: DataAgentHost["askUser"];
  vault: SqlPlaceholderVault;
}): DataAgentHost["askUser"] {
  return (request) => {
    const optionLabels = request.options.map(vault.unmaskText);
    const hasRealLabel = optionLabels.some((label, index) => {
      return label !== request.options[index];
    });
    return askUser({
      ...request,
      question: vault.unmaskText(request.question),
      ...(hasRealLabel ? { optionLabels } : {}),
    });
  };
}

function _restoringReadColumnValues(options: {
  host: DataAgentHost;
  vault: SqlPlaceholderVault;
}): DataAgentHost["readColumnValues"] {
  const { host, vault } = options;
  return async (sql) => {
    const problem = _getSqlPlaceholderError({ sql, vault });
    if (problem !== undefined) {
      return { error: problem };
    }
    const restoredSql = vault.restore(sql);
    const values = await host.readColumnValues(restoredSql);
    if (!Array.isArray(values)) {
      return { error: vault.maskResultText(values.error) };
    }
    return restoredSql === sql
      ? values
      : values.map((value) => {
          return vault.getPlaceholder(value) ?? value;
        });
  };
}

/**
 * Wraps a data agent host so SQL the model writes with page placeholders
 * (`'<value 1>'`) runs with the values the vault holds. `showQuery` and
 * `readColumnValues` restore before running, so the explorer, the chat
 * result card, and DuckDB all get the real SQL. SQL with an unknown
 * placeholder, or one inside a longer string, fails without running, with
 * the reason for the model.
 *
 * A dashboard chart's check is restored and masked like a query. A
 * dashboard block is restored before the host shows or saves it. The text
 * the user reads (a query's summary, a question card's question and option
 * labels) shows real values, and none of it goes back to the model.
 *
 * Nothing the model reads back carries a restored value: a query's column
 * names, preview cells, and error are masked, and a lookup that ran with
 * placeholders returns each held value as its placeholder.
 *
 * Use it for any host whose model is hosted, for example the browser's
 * conversation host or an eval host that mirrors it.
 */
export function createPlaceholderRestoringHost(
  host: DataAgentHost,
  vault: SqlPlaceholderVault,
  options: Readonly<{
    resolveDashboardAliasText?: DashboardAliasTextResolver;
  }> = {},
): DataAgentHost {
  return {
    ...host,
    showQuery: _restoringShowQuery({ showQuery: host.showQuery, vault }),
    askUser: _restoringAskUser({ askUser: host.askUser, vault }),
    readColumnValues: _restoringReadColumnValues({ host, vault }),
    isHeldPlaceholder: vault.isHeldPlaceholder,
    checkQuery: host.checkQuery
      ? _restoringCheckQuery({ checkQuery: host.checkQuery, vault })
      : undefined,
    addDashboardBlock: host.addDashboardBlock
      ? _restoringAddDashboardBlock({
          addDashboardBlock: host.addDashboardBlock,
          vault,
          resolveDashboardAliasText: options.resolveDashboardAliasText,
        })
      : undefined,
    renameDashboard: host.renameDashboard
      ? _restoringRenameDashboard({
          renameDashboard: host.renameDashboard,
          vault,
          resolveDashboardAliasText: options.resolveDashboardAliasText,
        })
      : undefined,
  };
}
