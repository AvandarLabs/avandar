import { isRecord } from "../isRecord";
import type { TokenRow } from "../TokenRows/TokenRows.types";

function _pluralizeRoleCount(
  options: Readonly<{ count: number; surface: "graphic" | "stage" }>,
): string {
  const noun = options.count === 1 ? "role" : "roles";
  return `${options.count} ${options.surface} ${noun}`;
}

function _buildUnusedPrefix(
  options: Readonly<{
    linkedRoles: readonly TokenRow[];
    usedTokens?: readonly string[];
    itemName?: string;
  }>,
): string {
  if (!options.usedTokens || options.usedTokens.length === 0) {
    return "";
  }
  if (options.linkedRoles.length === 0) {
    return "";
  }
  const usedSet = new Set(options.usedTokens);
  const hasUsedRole = options.linkedRoles.some((role) => {
    return usedSet.has(role.path);
  });
  return hasUsedRole
    ? ""
    : `Not used by ${(options.itemName ?? "this preview").toLowerCase()}. `;
}

type GetFontFamilyScopeFromRowsOptions = {
  rows: readonly TokenRow[];
  tokenPath: string;
  scopeLabel: string;
  usedTokens?: readonly string[];
  itemName?: string;
};

/**
 * Summarizes which semantic text roles point at an atomic `fontFamily` token
 * so editing one atomic entry never implies changing roles pointing elsewhere.
 */
export function getFontFamilyScopeFromRows(
  options: Readonly<GetFontFamilyScopeFromRowsOptions>,
): string {
  const reference = `$${options.tokenPath}`;
  const linkedRoles = options.rows.filter((row) => {
    return (
      row.definition.kind === "typeStyle" &&
      isRecord(row.value) &&
      row.value.family === reference
    );
  });
  const graphicCount = linkedRoles.filter((row) => {
    return row.definition.surface === "graphic";
  }).length;
  const stageCount = linkedRoles.filter((row) => {
    return row.definition.surface === "stage";
  }).length;
  const parts = [
    ...(graphicCount > 0
      ? [_pluralizeRoleCount({ count: graphicCount, surface: "graphic" })]
      : []),
    ...(stageCount > 0
      ? [_pluralizeRoleCount({ count: stageCount, surface: "stage" })]
      : []),
  ];
  const unusedPrefix = _buildUnusedPrefix({
    linkedRoles,
    usedTokens: options.usedTokens,
    itemName: options.itemName,
  });
  return parts.length === 0
    ? `${unusedPrefix}Scope: ${options.scopeLabel}. No text roles currently point here; roles pointing elsewhere stay unchanged.`
    : `${unusedPrefix}Scope: ${options.scopeLabel}. Linked to ${parts.join(" and ")}; roles pointing elsewhere stay unchanged.`;
}
