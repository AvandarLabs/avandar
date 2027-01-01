import { mkdir, open, realpath } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { isPlainObject, traverse } from "@avandar/utils";
import { z } from "zod";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { compareWithOldReaders } from "@/views/DataPageView/conversion/compareWithOldReaders";
import { makeConversionReport } from "@/views/DataPageView/conversion/makeConversionReport";
import { makeConversionResultFromAvaPageConfig } from "@/views/DataPageView/conversion/makeConversionResultFromAvaPageConfig";
import { ConversionReportFiles } from "./ConversionReportFiles";
import type { SourceFields } from "$/models/DataPage/gadgets/GadgetDescriptor.types";
import type { ConversionChangeKind } from "@/views/DataPageView/conversion/ConversionChange.types";
import type { ConvertedPage } from "@/views/DataPageView/conversion/makeConversionReport";
import type { Stats } from "node:fs";

const ExportSchema = z.object({
  version: z.literal(1),
  pages: z.array(
    z.object({
      id: z.string(),
      workspaceId: z.string(),
      name: z.string(),
      visibility: z.string(),
      config: z.json(),
    }),
  ),
  datasetColumns: z.record(z.string(), z.array(z.string())),
});

type PageExport = z.infer<typeof ExportSchema>;
type ExportedPage = PageExport["pages"][number];
type PageOutcome = Exclude<ConvertedPage["outcome"], "failed">;

const OUTCOME_BY_CHANGE: Record<ConversionChangeKind, PageOutcome> = {
  block_hidden: "something_lost",
  block_unknown: "something_lost",
  header_text_hidden: "something_lost",
  web_address: "something_lost",
  filter_removed: "something_lost",
  filter_merged: "something_lost",
  numbers_may_change: "numbers_may_change",
  share_of_total: "numbers_may_change",
  filter_text_pattern: "numbers_may_change",
  filter_turned_off: "looks_different",
  filter_not_followed: "something_lost",
  filter_kept_in_query: "something_lost",
  filter_own_wins: "looks_different",
  width_changed: "looks_different",
  spacing_changed: "looks_different",
  rows_stacked: "looks_different",
  phone_order: "looks_different",
  filter_moved: "looks_different",
  chart_settings_unreadable: "something_lost",
  chart_query_removed: "something_lost",
  chart_bindings_cleared: "something_lost",
  old_form_in_column: "looks_different",
  id_changed: "looks_different",
};

const OUTCOME_ORDER: readonly PageOutcome[] = [
  "same",
  "looks_different",
  "numbers_may_change",
  "something_lost",
];

function _getRawBlockCounts(config: unknown): Record<string, number> {
  const types: string[] = [];
  traverse(config, (node) => {
    if (
      isPlainObject(node) &&
      typeof node.type === "string" &&
      isPlainObject(node.props) &&
      typeof node.props.id === "string"
    ) {
      types.push(node.type);
    }
  });
  return _getBlockCounts(types);
}

function _getBlockCounts(types: readonly string[]): Record<string, number> {
  const counts = new Map<string, number>();
  types.forEach((type) => {
    return counts.set(type, (counts.get(type) ?? 0) + 1);
  });
  return Object.fromEntries(counts);
}

function _getStoredVersion(config: unknown): number | undefined {
  if (!isPlainObject(config) || !isPlainObject(config.root)) {
    return undefined;
  }
  const rootProps = isPlainObject(config.root.props)
    ? config.root.props
    : config.root;
  return typeof rootProps.schemaVersion === "number"
    ? rootProps.schemaVersion
    : undefined;
}

function _classifyConvertedPage({
  mismatches,
  changes,
}: Readonly<{
  mismatches: readonly string[];
  changes: ReadonlyArray<{ kind: ConversionChangeKind }>;
}>): PageOutcome {
  return mismatches.length > 0
    ? "something_lost"
    : changes.reduce<PageOutcome>((highest, { kind }) => {
        const current = OUTCOME_BY_CHANGE[kind];
        return OUTCOME_ORDER.indexOf(current) > OUTCOME_ORDER.indexOf(highest)
          ? current
          : highest;
      }, "same");
}

function _getConvertedBlockCounts(
  document: Readonly<DataPageDocument.T>,
): Record<string, number> {
  return _getBlockCounts(
    DataPageDocument.getBlocks(document).map((block) => {
      return block.type === "gadget" ? block.kind : block.type;
    }),
  );
}

function _convertPage(
  options: Readonly<{ page: Readonly<ExportedPage>; fields: SourceFields }>,
): ConvertedPage {
  const {
    page: { config, id, name, visibility },
    fields,
  } = options;
  const initial: ConvertedPage = {
    id,
    name,
    visibility,
    version: _getStoredVersion(config),
    outcome: "failed",
    blocksBefore: {},
    blocksAfter: {},
    mismatches: [],
    changes: [],
  };

  try {
    initial.blocksBefore = _getRawBlockCounts(config);
    const result = makeConversionResultFromAvaPageConfig({
      config,
      name,
      fields,
    });
    if (result.status === "failed") {
      return { ...initial, failure: result.detail };
    }
    const { document, changes } = result;
    const mismatches = compareWithOldReaders({
      config,
      document,
      changes,
      fields,
    });
    const outcome = _classifyConvertedPage({ mismatches, changes });
    const blocksAfter = _getConvertedBlockCounts(document);
    return { ...initial, outcome, blocksAfter, mismatches, changes };
  } catch (error: unknown) {
    const failure = error instanceof Error ? error.message : String(error);
    return { ...initial, failure };
  }
}

async function _readExport(
  fromFile: string,
): Promise<{ input: Stats; data: PageExport }> {
  const file = await open(fromFile, "r");
  try {
    const input = await file.stat();
    const contents = await file.readFile("utf8");
    const invalidExport =
      "Could not read this page export. Make a fresh export with exportDataPages.sql.";
    const json: unknown = (() => {
      try {
        return JSON.parse(contents);
      } catch {
        throw new Error(invalidExport);
      }
    })();
    const result = ExportSchema.safeParse(json);
    if (!result.success) {
      throw new Error(invalidExport);
    }
    return { input, data: result.data };
  } finally {
    await file.close();
  }
}

function _getConversionCounts(convertedPages: readonly ConvertedPage[]): {
  failed: number;
  mismatches: number;
} {
  const failed = convertedPages.filter(({ outcome }) => {
    return outcome === "failed";
  }).length;
  const mismatches = convertedPages.reduce((count, page) => {
    return count + page.mismatches.length;
  }, 0);

  return { failed, mismatches };
}

/**
 * Writes a private Markdown report for reviewers of a saved page export.
 * Returns the report path, aggregate counts and the CLI's exit status.
 */
export async function runDryRun(
  options: Readonly<{
    fromFile: string;
    outFolder?: string;
  }>,
): Promise<{
  reportPath: string;
  exitCode: number;
  summary: { converted: number; failed: number; mismatches: number };
}> {
  const { fromFile, outFolder = dirname(fromFile) } = options;
  const { existingFolder, outputFolder } =
    await ConversionReportFiles.locateReportFolder(resolve(outFolder));
  const reportPath = join(outputFolder, ConversionReportFiles.REPORT_NAME);
  const inputPath = await realpath(fromFile);
  if (inputPath === reportPath) {
    throw new Error(ConversionReportFiles.REPORT_COLLISION);
  }
  ConversionReportFiles.assertUntrackedReport({ existingFolder, reportPath });
  const {
    input,
    data: { pages, datasetColumns },
  } = await _readExport(inputPath);
  const fields: SourceFields = { datasets: datasetColumns, caseTypes: {} };
  const convertedPages = pages.map((page) => {
    return _convertPage({ page, fields });
  });
  const { failed, mismatches } = _getConversionCounts(convertedPages);

  await mkdir(outputFolder, { recursive: true });
  await ConversionReportFiles.writePrivateReport({
    reportPath,
    contents: makeConversionReport(convertedPages, new Date()),
    input,
  });
  return {
    reportPath,
    exitCode: failed + mismatches > 0 ? 1 : 0,
    summary: { converted: pages.length - failed, failed, mismatches },
  };
}

async function _main(): Promise<void> {
  try {
    const { values } = parseArgs({
      options: { "from-file": { type: "string" }, out: { type: "string" } },
    });
    const fromFile = values["from-file"];
    if (!fromFile) {
      throw new Error(
        "Pass --from-file with the JSON file from exportDataPages.sql.",
      );
    }
    const { exitCode, reportPath, summary } = await runDryRun({
      fromFile,
      outFolder: values.out,
    });
    console.log(`Wrote ${reportPath}`);
    console.log(
      `${summary.converted} converted, ${summary.failed} failed, ${summary.mismatches} mismatches`,
    );
    process.exitCode = exitCode;
  } catch (error: unknown) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}

// Without --script, vite-node keeps its own launcher in argv[1].
if (basename(process.argv[1] ?? "") === "vite-node.mjs") {
  void _main();
}
