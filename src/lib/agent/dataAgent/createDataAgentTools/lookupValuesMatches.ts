import type { DataAgentDataset } from "$/agent/dataAgent/buildDataAgentSystemPrompt";
import type { SqlTableAlias } from "$/models/chat/SqlTableAlias/SqlTableAlias";
import type { ColumnCodes } from "$/models/dataDictionaries/ColumnCodes/ColumnCodes";
import { propEq } from "@avandar/utils";

/** A value the user named, matched against how the data stores it. */
export type LookupMatch = {
  named: string;
  storedValue: string | undefined;
  /** Set when the code list answered: the label `storedValue` stands for. */
  codeLabel?: string;
};

/** Text the model may have meant as a page placeholder, with any spacing. */
const PLACEHOLDER_LIKE = /^['"`]?\s*<\s*value\s*(\d+)\s*>\s*['"`]?$/i;

/**
 * The page placeholder (`<value N>`) a looked-up value or one of its forms
 * names, ignoring quotes, case, and spacing, or undefined for a plain value.
 */
export function readPlaceholder(
  value: Readonly<{ named: string; forms: readonly string[] }>,
): string | undefined {
  return [value.named, ...value.forms]
    .map((text) => {
      const placeholderNumber = PLACEHOLDER_LIKE.exec(text.trim())?.[1];
      return placeholderNumber === undefined
        ? undefined
        : `<value ${Number(placeholderNumber)}>`;
    })
    .find((placeholder) => {
      return placeholder !== undefined;
    });
}

/** The stored-value lines for values the data search found. */
export function describeMatches(matches: readonly LookupMatch[]): string {
  return matches
    .map((match) => {
      return `"${match.named}" is stored as "${match.storedValue}"`;
    })
    .join("; ");
}

/**
 * Reports codes a column's code list gave. A code list is metadata the
 * model already has, not row data, so nothing here asks for approval.
 */
export function describeCodeListMatches(
  matched: readonly LookupMatch[],
): string[] {
  return matched.map((match) => {
    return `"${match.named}" is stored as code ${match.storedValue} (${match.codeLabel} in the column's code list).`;
  });
}

/** The code list of one column of the dataset an alias names, if any. */
export function findColumnCodes({
  datasets,
  alias,
  columnName,
}: Readonly<{
  datasets: readonly DataAgentDataset[];
  alias: SqlTableAlias.T;
  columnName: string;
}>): ColumnCodes.Context | undefined {
  if (alias.kind !== "dataset") {
    return undefined;
  }
  return datasets
    .find((dataset) => {
      return dataset.id === alias.datasetId;
    })
    ?.columns.find(propEq("name", columnName))?.codes;
}
