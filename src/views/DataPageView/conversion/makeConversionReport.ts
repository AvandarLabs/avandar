import type {
  ConversionChange,
  ConversionChangeKind,
} from "./ConversionChange.types";

/** One converted page and the evidence used to review its outcome. */
export type ConvertedPage = {
  id: string;
  name: string;
  visibility: string;
  version: number | undefined;
  outcome:
    | "same"
    | "looks_different"
    | "numbers_may_change"
    | "something_lost"
    | "failed";
  blocksBefore: Record<string, number>;
  blocksAfter: Record<string, number>;
  mismatches: string[];
  changes: ConversionChange[];
  failure?: string;
};

function _cell(value: unknown): string {
  return String(value ?? "")
    .replace(/\\/g, "\\\\")
    .replace(/\|/g, "\\|")
    .replace(/[\r\n]+/g, " ");
}

function _makeChangeTable({
  sorted,
  kinds,
}: Readonly<{
  sorted: readonly ConvertedPage[];
  kinds: readonly ConversionChangeKind[];
}>): string {
  const rows = sorted.flatMap((page) => {
    return page.changes
      .filter((change) => {
        return (
          kinds.includes(change.kind) &&
          (change.kind !== "filter_text_pattern" ||
            change.blockId !== undefined)
        );
      })
      .map((change) => {
        return `| ${_cell(page.name)} | ${_cell(change.blockId)} | ${_cell(change.detail)} |`;
      });
  });
  return ["| Page | Chart | Detail |", "| --- | --- | --- |", ...rows].join(
    "\n",
  );
}

function _countComputedCharts(pages: readonly ConvertedPage[]): number {
  return new Set(
    pages.flatMap((page) => {
      return page.changes
        .filter((change) => {
          return (
            (change.kind === "filter_kept_in_query" ||
              change.kind === "filter_not_followed") &&
            change.blockId
          );
        })
        .map((change) => {
          return `${page.id}:${change.blockId}`;
        });
    }),
  ).size;
}

function _formatPage(page: Readonly<ConvertedPage>): string {
  return [
    `### ${_cell(page.name)} (${_cell(page.id)})`,
    `- Outcome: ${page.outcome}`,
    `- Visibility: ${_cell(page.visibility)}. Version: ${_cell(page.version ?? "unknown")}`,
    `- Blocks before: ${_cell(JSON.stringify(page.blocksBefore))}`,
    `- Blocks after: ${_cell(JSON.stringify(page.blocksAfter))}`,
    ...(page.failure ? [`- Failure: ${_cell(page.failure)}`] : []),
    ...page.mismatches.map((mismatch) => {
      return `- Mismatch: ${_cell(mismatch)}`;
    }),
    ...page.changes.map((change) => {
      return `- ${change.kind}${change.blockId ? ` (${_cell(change.blockId)})` : ""}: ${_cell(change.detail)}`;
    }),
  ].join("\n");
}

/** Formats a dry run for owners reviewing changes before conversion. */
export function makeConversionReport(
  pages: readonly ConvertedPage[],
  madeAt: Date,
): string {
  const order = [
    "failed",
    "something_lost",
    "numbers_may_change",
    "looks_different",
    "same",
  ] as const;
  const sorted = [...pages].sort((a, b) => {
    return order.indexOf(a.outcome) - order.indexOf(b.outcome);
  });
  const computed = _countComputedCharts(pages);
  return (
    [
      `# Conversion report\n\n${pages.length} pages. Generated ${madeAt.toISOString()}.`,
      `Column-name keyed charts are included in this dry run. M23 must not store pages containing them until AVA-1082 is in.`,
      "On new pages, filters with a list of choices ignore spaces around stored values, and the export contains no stored values to show which charts this affects.",
      order
        .map((outcome) => {
          return `- ${outcome}: ${
            pages.filter((page) => {
              return page.outcome === outcome;
            }).length
          }`;
        })
        .join("\n"),
      `Computed column charts: ${computed}`,
      `## Charts whose numbers may change\n\n${_makeChangeTable({ sorted, kinds: ["numbers_may_change", "share_of_total", "filter_text_pattern"] })}`,
      `## Charts that stop following a filter\n\n${_makeChangeTable({ sorted, kinds: ["filter_not_followed", "filter_kept_in_query"] })}`,
      `## Merged filters\n\n${_makeChangeTable({ sorted, kinds: ["filter_merged"] })}`,
      `## Pages\n\n${sorted
        .map((page) => {
          return _formatPage(page);
        })
        .join("\n\n")}`,
    ].join("\n\n") + "\n"
  );
}
