import { clsx } from "clsx";
import { RowIssueContext } from "../RowIssueContext/RowIssueContext";
import { TokenControl } from "../TokenControl";
import { useTokenEditor } from "../TokenEditorContext";
import { TokenRows } from "../TokenRows/TokenRows";
import { type TokenRow } from "../TokenRows/TokenRows.types";
import { getFitIssuesForTokenRow } from "./getFitIssuesForTokenRow";
import { getFontFamilyScopeFromRows } from "./getFontFamilyScopeFromRows";
import { ItemOverrideNote } from "./ItemOverrideNote/ItemOverrideNote";
import css from "./TokenRow.module.css";
import { TokenRowFitIssue } from "./TokenRowFitIssue/TokenRowFitIssue";
import { TokenRowHeader } from "./TokenRowHeader/TokenRowHeader";
import { TokenRowIssue } from "./TokenRowIssue/TokenRowIssue";
import { useTokenRowLabel } from "./useTokenRowLabel";
import type { ReactNode } from "react";

type Props = { row: TokenRow };

function _getRowDescription(
  options: Readonly<{
    row: TokenRow;
    rows: readonly TokenRow[];
    scopeLabel: string;
  }>,
): string {
  if (!options.row.path.startsWith("atomic.fontFamily.")) {
    return options.row.definition.description;
  }
  return getFontFamilyScopeFromRows({
    rows: options.rows,
    tokenPath: options.row.path,
    scopeLabel: options.scopeLabel,
  });
}

/**
 * One token: its name and state, its control, its path and description, and
 * any problem. An inherited item-scope value shows muted text and an
 * "Same as the theme" tag, and its chips and previews dim. A problem puts the
 * control's inputs in Mantine's error state and adds an alert line.
 */
export function TokenRow({ row }: Readonly<Props>): ReactNode {
  const editor = useTokenEditor();
  const label = useTokenRowLabel()(row);
  const issue = TokenRows.findTokenRowIssue({
    issues: editor.issues,
    tokenPath: row.path,
  });
  const fitGuidance = getFitIssuesForTokenRow({
    row,
    rows: editor.rows,
    fitIssues: editor.fitIssues,
  });
  const hasProblem = issue !== undefined || fitGuidance !== undefined;
  const isInherited =
    editor.scope.kind === "item" && row.overrideState === "none";
  const scopeLabel =
    editor.scope.kind === "item" && editor.item
      ? editor.item.scopeLabel
      : "Whole theme";
  const description = _getRowDescription({
    row,
    rows: editor.rows,
    scopeLabel,
  });
  return (
    <div
      className={clsx(
        css.tokenRow,
        isInherited && css.tokenRowInherited,
        hasProblem && css.tokenRowHasIssue,
      )}
      data-token-path={row.path}
      data-token-has-issue={hasProblem ? "true" : undefined}
    >
      <TokenRowHeader
        row={row}
        label={label}
        isInherited={isInherited}
        hasIssue={issue !== undefined}
      />
      {row.itemOverride ? <ItemOverrideNote label={label} /> : null}
      <RowIssueContext.Provider value={hasProblem}>
        <TokenControl row={row} label={label} />
      </RowIssueContext.Provider>
      <p className={css.tokenRowMeta}>
        <code className={css.tokenRowPath}>{row.path}</code> {description}
      </p>
      {issue ? (
        <TokenRowIssue issue={issue} kind={row.definition.kind} />
      ) : null}
      {!issue && fitGuidance ? (
        <TokenRowFitIssue guidance={fitGuidance} />
      ) : null}
    </div>
  );
}
