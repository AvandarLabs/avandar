import type { ConversionChange, ConversionChangeKind } from "./ConversionChange.types";

/** One converted page and the evidence used to review its outcome. */
export type ConvertedPage = {
  id: string; name: string; visibility: string; version: number | undefined;
  outcome: "same" | "looks_different" | "numbers_may_change" | "something_lost" | "failed";
  blocksBefore: Record<string, number>; blocksAfter: Record<string, number>;
  mismatches: string[]; changes: ConversionChange[]; failure?: string;
};

function _cell(value: unknown): string {
  return String(value ?? "").replace(/\\/g, "\\\\").replace(/\|/g, "\\|").replace(/[\r\n]+/g, " ");
}

/** Formats a dry run for owners reviewing changes before conversion. */
export function makeConversionReport(pages: readonly ConvertedPage[], madeAt: Date): string {
  const order = ["failed", "something_lost", "numbers_may_change", "looks_different", "same"] as const;
  const sorted = [...pages].sort((a, b) => order.indexOf(a.outcome) - order.indexOf(b.outcome));
  const table = (...kinds: ConversionChangeKind[]): string => {
    const rows = sorted.flatMap((page) => page.changes.filter((change) => kinds.includes(change.kind) && (change.kind !== "filter_text_pattern" || change.blockId !== undefined)).map((change) => `| ${_cell(page.name)} | ${_cell(change.blockId)} | ${_cell(change.detail)} |`));
    return ["| Page | Chart | Detail |", "| --- | --- | --- |", ...rows].join("\n");
  };
  const computed = new Set(pages.flatMap((page) => page.changes.filter((change) => (change.kind === "filter_kept_in_query" || change.kind === "filter_not_followed") && change.blockId).map((change) => `${page.id}:${change.blockId}`))).size;
  return [
    `# Conversion report\n\n${pages.length} pages. Generated ${madeAt.toISOString()}.`,
    `Column-name keyed charts are included in this dry run. M23 must not store pages containing them until AVA-1082 is in.`,
    order.map((outcome) => `- ${outcome}: ${pages.filter((page) => page.outcome === outcome).length}`).join("\n"),
    `Computed column charts: ${computed}`,
    `## Charts whose numbers may change\n\n${table("numbers_may_change", "share_of_total", "filter_text_pattern")}`,
    `## Charts that stop following a filter\n\n${table("filter_not_followed")}`,
    `## Merged filters\n\n${table("filter_merged")}`,
    `## Pages\n\n${sorted.map((page) => [
      `### ${_cell(page.name)} (${_cell(page.id)})`,
      `- Outcome: ${page.outcome}`,
      `- Visibility: ${_cell(page.visibility)}. Version: ${_cell(page.version ?? "unknown")}`,
      `- Blocks before: ${_cell(JSON.stringify(page.blocksBefore))}`,
      `- Blocks after: ${_cell(JSON.stringify(page.blocksAfter))}`,
      ...(page.failure ? [`- Failure: ${_cell(page.failure)}`] : []),
      ...page.mismatches.map((mismatch) => `- Mismatch: ${_cell(mismatch)}`),
      ...page.changes.map((change) => `- ${change.kind}${change.blockId ? ` (${_cell(change.blockId)})` : ""}: ${_cell(change.detail)}`),
    ].join("\n")).join("\n\n")}`,
  ].join("\n\n") + "\n";
}
