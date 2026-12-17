import { clsx } from "clsx";
import { findLinkedCapabilityIssueForRow } from "../FontFitStatus/capabilityIssues/capabilityIssueGuidance";
import { RowIssueContext } from "../RowIssueContext/RowIssueContext";
import { TokenControl } from "../TokenControl";
import { useTokenEditor } from "../TokenEditorContext";
import { type TokenRow } from "../TokenRows/TokenRows.types";
import { getFitIssuesForTokenRow } from "./getFitIssuesForTokenRow";
import { getFontFamilyScopeFromRows } from "./getFontFamilyScopeFromRows";
import { ItemOverrideNote } from "./ItemOverrideNote/ItemOverrideNote";
import css from "./TokenRow.module.css";
import { TokenRowFitIssue } from "./TokenRowFitIssue/TokenRowFitIssue";
import { TokenRowHeader } from "./TokenRowHeader/TokenRowHeader";
import { TokenRowIssue } from "./TokenRowIssue/TokenRowIssue";
import { useTokenRowLabel } from "./useTokenRowLabel";
import type { TokenEditorContextValue } from "../TokenEditorContext";
import type { ReactNode } from "react";

type Props = { row: TokenRow };

type TokenRowFacts = Readonly<{
  issue: ReturnType<typeof findLinkedCapabilityIssueForRow>;
  fitGuidance: ReturnType<typeof getFitIssuesForTokenRow>;
  hasProblem: boolean;
  isInherited: boolean;
  description: string;
}>;

type GetRowDescriptionOptions = {
  row: TokenRow;
  rows: readonly TokenRow[];
  scopeLabel: string;
  usedTokens?: readonly string[];
  itemName?: string;
};

function _getRowDescription(
  options: Readonly<GetRowDescriptionOptions>,
): string {
  if (!options.row.path.startsWith("atomic.fontFamily.")) {
    return options.row.definition.description;
  }
  return getFontFamilyScopeFromRows({
    rows: options.rows,
    tokenPath: options.row.path,
    scopeLabel: options.scopeLabel,
    usedTokens: options.usedTokens,
    itemName: options.itemName,
  });
}

/**
 * What a row shows about its linked problems, whether it is inherited from
 * the theme, and its description, all read from the editor's current state.
 */
function _getTokenRowFacts(
  options: Readonly<{ row: TokenRow; editor: TokenEditorContextValue }>,
): TokenRowFacts {
  const { row, editor } = options;
  const issue = findLinkedCapabilityIssueForRow({
    row,
    rows: editor.rows,
    issues: editor.issues,
  });
  const fitGuidance = getFitIssuesForTokenRow({
    row,
    rows: editor.rows,
    fitIssues: editor.fitIssues,
    currentItemId: editor.item?.id,
  });
  const scopeLabel =
    editor.scope.kind === "item" && editor.item
      ? editor.item.scopeLabel
      : "Whole theme";
  return {
    issue,
    fitGuidance,
    hasProblem: issue !== undefined || fitGuidance !== undefined,
    isInherited: editor.scope.kind === "item" && row.overrideState === "none",
    description: _getRowDescription({
      row,
      rows: editor.rows,
      scopeLabel,
      usedTokens: editor.usedTokens,
      itemName: editor.item?.name,
    }),
  };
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
  const { issue, fitGuidance, hasProblem, isInherited, description } =
    _getTokenRowFacts({ row, editor });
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
