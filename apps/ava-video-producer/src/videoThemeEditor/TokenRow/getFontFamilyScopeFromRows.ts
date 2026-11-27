import { isRecord } from "../isRecord";
import type { TokenRow } from "../tokenRows/tokenRows.types";

function _pluralizeRoleCount(
  options: Readonly<{ count: number; surface: "graphic" | "stage" }>,
): string {
  const noun = options.count === 1 ? "role" : "roles";
  return `${options.count} ${options.surface} ${noun}`;
}

/**
 * Summarizes which semantic text roles point at an atomic `fontFamily` token
 * so editing one atomic entry never implies changing roles pointing elsewhere.
 */
export function getFontFamilyScopeFromRows(
  options: Readonly<{
    rows: readonly TokenRow[];
    tokenPath: string;
    scopeLabel: string;
  }>,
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
  if (parts.length === 0) {
    return `Scope: ${options.scopeLabel}. No text roles currently point here; roles pointing elsewhere stay unchanged.`;
  }
  return `Scope: ${options.scopeLabel}. Linked to ${parts.join(" and ")}; roles pointing elsewhere stay unchanged.`;
}
