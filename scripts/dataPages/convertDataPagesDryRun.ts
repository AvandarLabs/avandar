import { spawnSync } from "node:child_process";
import {
  lstat,
  mkdir,
  mkdtemp,
  open,
  realpath,
  rename,
  rm,
  unlink,
  writeFile,
} from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { isPlainObject, traverse } from "@avandar/utils";
import { compareWithOldReaders } from "@/views/DataPageView/conversion/compareWithOldReaders";
import { convertAvaPageConfig } from "@/views/DataPageView/conversion/convertAvaPageConfig";
import { makeConversionReport } from "@/views/DataPageView/conversion/makeConversionReport";
import { z } from "zod";
import type { Stats } from "node:fs";
import type { SourceFields } from "$/models/DataPage/gadgets/GadgetDescriptor.types";
import type { ConversionChangeKind } from "@/views/DataPageView/conversion/ConversionChange.types";
import type { ConvertedPage } from "@/views/DataPageView/conversion/makeConversionReport";

const REPORT_NAME = "conversion-report.md";
const REPORT_COLLISION = "The report would replace the export. Pass --out with a different folder.";

const ExportSchema = z.object({
  version: z.literal(1),
  pages: z.array(z.object({
    id: z.string(),
    workspaceId: z.string(),
    name: z.string(),
    visibility: z.string(),
    config: z.json(),
  })),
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
  chart_became_visible: "looks_different",
  chart_bindings_cleared: "looks_different",
  old_form_in_column: "looks_different",
  id_changed: "looks_different",
};

const OUTCOME_ORDER: readonly PageOutcome[] = [
  "same",
  "looks_different",
  "numbers_may_change",
  "something_lost",
];

function _getErrorCode(error: unknown): unknown {
  return error instanceof Error && "code" in error ? error.code : undefined;
}

async function _locateFolder(folder: string): Promise<{
  existingFolder: string;
  outputFolder: string;
}> {
  try {
    const realFolder = await realpath(folder);
    return { existingFolder: realFolder, outputFolder: realFolder };
  } catch (error: unknown) {
    const parent = dirname(folder);
    if (_getErrorCode(error) !== "ENOENT" || parent === folder) {
      throw error;
    }
    const { existingFolder, outputFolder } = await _locateFolder(parent);
    return { existingFolder, outputFolder: join(outputFolder, basename(folder)) };
  }
}

function _assertUntrackedReport(existingFolder: string, reportPath: string): void {
  const configOverrides = new Set(["GIT_CONFIG_GLOBAL", "GIT_CONFIG_SYSTEM", "GIT_CONFIG_NOSYSTEM"]);
  const inherited = Object.entries(process.env);
  if (inherited.some(([name]) => name.toUpperCase().startsWith("GIT_CONFIG") && !configOverrides.has(name))) {
    throw new Error("Could not safely assess the Git configuration for the report location.");
  }
  // Keep the caller's selected config files, but not repository, discovery,
  // worktree, or index overrides. Verify that config files do not redirect the
  // destination to a different repository or worktree either.
  const env = Object.fromEntries(inherited.filter(([name]) => {
    return !name.toUpperCase().startsWith("GIT_") || configOverrides.has(name);
  }));
  const repositoryEnv = {
    ...env,
    GIT_CONFIG_GLOBAL: "/dev/null",
    GIT_CONFIG_SYSTEM: "/dev/null",
    GIT_CONFIG_NOSYSTEM: "1",
  };
  const runGit = (args: string[], gitEnv: NodeJS.ProcessEnv) => spawnSync(
    "git",
    ["-C", existingFolder, ...args],
    { encoding: "utf8", env: gitEnv },
  );
  const repo = runGit(["rev-parse", "--is-inside-work-tree"], repositoryEnv);
  if (
    (repo.status === 128 && repo.stderr.includes("not a git repository")) ||
    (repo.status === 0 && repo.stdout.trim() === "false")
  ) {
    return;
  }
  if (repo.status !== 0 || repo.stdout.trim() !== "true") {
    throw new Error("Could not check the report location with Git. Check that Git is installed and the folder is accessible.");
  }
  const identityArgs = ["rev-parse", "--show-toplevel", "--absolute-git-dir"];
  const actualIdentity = runGit(identityArgs, repositoryEnv);
  const effectiveIdentity = runGit(identityArgs, env);
  if (actualIdentity.status !== 0 || effectiveIdentity.status !== 0 || actualIdentity.stdout !== effectiveIdentity.stdout) {
    throw new Error("Could not safely assess the Git configuration for the report location.");
  }
  // Check the real index separately, even if effective config changes how Git
  // interprets ignore rules.
  const tracked = runGit(["ls-files", "--error-unmatch", "--", reportPath], repositoryEnv);
  if (tracked.status !== 1) {
    throw new Error("Git does not ignore the report location. Pass --out with an ignored folder or a folder outside the repository.");
  }
  const ignored = runGit(["check-ignore", "-q", "--", reportPath], env);
  if (ignored.status !== 0) {
    throw new Error("Git does not ignore the report location. Pass --out with an ignored folder or a folder outside the repository.");
  }
}

async function _assertReportDestination(reportPath: string, input: Stats): Promise<void> {
  const outputFolder = dirname(reportPath);
  if (await realpath(outputFolder) !== outputFolder) {
    throw new Error("The report folder changed during conversion. Check the folder and try again.");
  }
  _assertUntrackedReport(outputFolder, reportPath);
  const output = await lstat(reportPath).catch((error: unknown) => {
    if (_getErrorCode(error) === "ENOENT") {
      return undefined;
    }
    throw error;
  });
  if (output === undefined) {
    return;
  }
  if (input.dev === output.dev && input.ino === output.ino) {
    throw new Error(REPORT_COLLISION);
  }
  if (!output.isFile() || output.nlink !== 1) {
    throw new Error("The report must be a regular file without other links. Pass --out with a different folder.");
  }
}

async function _writePrivateReport(options: Readonly<{
  reportPath: string;
  contents: string;
  input: Stats;
}>): Promise<void> {
  const { reportPath, contents, input } = options;
  await _assertReportDestination(reportPath, input);
  // Keep the staged report on the same filesystem for an atomic replacement.
  const stagingFolder = await mkdtemp(join(dirname(reportPath), ".conversion-report-"));
  const stagedReport = join(stagingFolder, REPORT_NAME);
  try {
    // The repository may ignore only the final report filename. Establish
    // and verify an ignore rule for the staging file before writing content.
    await writeFile(join(stagingFolder, ".gitignore"), "*\n", { flag: "wx", mode: 0o600 });
    _assertUntrackedReport(stagingFolder, stagedReport);
    await writeFile(stagedReport, contents, { flag: "wx", mode: 0o600 });
    await _assertReportDestination(reportPath, input);
    await rename(stagedReport, reportPath);
  } finally {
    // Keep the ignore rule in place until the sensitive file is gone.
    try {
      await unlink(stagedReport);
    } catch (error: unknown) {
      if (_getErrorCode(error) !== "ENOENT") {
        throw new Error(
          `Could not remove the staged conversion report at ${stagedReport}. Check the folder's permissions before removing it.`,
          { cause: error },
        );
      }
    }
    await rm(stagingFolder, { recursive: true, force: true });
  }
}

function _getRawBlockCounts(config: unknown): Record<string, number> {
  const types: string[] = [];
  traverse(config, (node) => {
    if (isPlainObject(node) && typeof node.type === "string" &&
      isPlainObject(node.props) && typeof node.props.id === "string") {
      types.push(node.type);
    }
  });
  return _getBlockCounts(types);
}

function _getBlockCounts(types: readonly string[]): Record<string, number> {
  const counts = new Map<string, number>();
  types.forEach((type) => counts.set(type, (counts.get(type) ?? 0) + 1));
  return Object.fromEntries(counts);
}

function _getStoredVersion(config: unknown): number | undefined {
  if (!isPlainObject(config) || !isPlainObject(config.root)) {
    return undefined;
  }
  const rootProps = isPlainObject(config.root.props) ? config.root.props : config.root;
  return typeof rootProps.schemaVersion === "number" ? rootProps.schemaVersion : undefined;
}

function _convertPage(page: Readonly<ExportedPage>, fields: SourceFields): ConvertedPage {
  const { config, id, name, visibility } = page;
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
    const result = convertAvaPageConfig({ config, name, fields });
    if (result.status === "failed") {
      return { ...initial, failure: result.detail };
    }
    const { document, changes } = result;
    const mismatches = compareWithOldReaders({ config, document, changes, fields });
    const outcome = mismatches.length > 0
      ? "something_lost"
      : changes.reduce<PageOutcome>((highest, { kind }) => {
        const current = OUTCOME_BY_CHANGE[kind];
        return OUTCOME_ORDER.indexOf(current) > OUTCOME_ORDER.indexOf(highest)
          ? current
          : highest;
      }, "same");
    const blocksAfter = _getBlockCounts(DataPageDocument.getBlocks(document).map((block) => (
      block.type === "gadget" ? block.kind : block.type
    )));
    return { ...initial, outcome, blocksAfter, mismatches, changes };
  } catch (error: unknown) {
    return {
      ...initial,
      failure: error instanceof Error ? error.message : String(error),
    };
  }
}

async function _readExport(fromFile: string): Promise<{ input: Stats; data: PageExport }> {
  const file = await open(fromFile, "r");
  try {
    const input = await file.stat();
    const contents = await file.readFile("utf8");
    const invalidExport = "Could not read this page export. Make a fresh export with exportDataPages.sql.";
    let json: unknown;
    try {
      json = JSON.parse(contents);
    } catch {
      throw new Error(invalidExport);
    }
    const result = ExportSchema.safeParse(json);
    if (!result.success) {
      throw new Error(invalidExport);
    }
    return { input, data: result.data };
  } finally {
    await file.close();
  }
}

/**
 * Writes a private Markdown report for reviewers of a saved page export.
 * Returns the report path, aggregate counts and the CLI's exit status.
 */
export async function runDryRun(options: Readonly<{
  fromFile: string;
  outFolder?: string;
}>): Promise<{
  reportPath: string;
  exitCode: number;
  summary: { converted: number; failed: number; mismatches: number };
}> {
  const { fromFile, outFolder = dirname(fromFile) } = options;
  const { existingFolder, outputFolder } = await _locateFolder(resolve(outFolder));
  const reportPath = join(outputFolder, REPORT_NAME);
  const inputPath = await realpath(fromFile);
  if (inputPath === reportPath) {
    throw new Error(REPORT_COLLISION);
  }
  _assertUntrackedReport(existingFolder, reportPath);
  const { input, data: { pages, datasetColumns } } = await _readExport(inputPath);
  const fields: SourceFields = { datasets: datasetColumns, caseTypes: {} };
  const convertedPages = pages.map((page) => _convertPage(page, fields));
  const failed = convertedPages.filter(({ outcome }) => outcome === "failed").length;
  const mismatches = convertedPages.reduce((count, page) => count + page.mismatches.length, 0);

  await mkdir(outputFolder, { recursive: true });
  await _writePrivateReport({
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
      throw new Error("Pass --from-file with the JSON file from exportDataPages.sql.");
    }
    const { exitCode, reportPath, summary } = await runDryRun({
      fromFile,
      outFolder: values.out,
    });
    console.log(`Wrote ${reportPath}`);
    console.log(`${summary.converted} converted, ${summary.failed} failed, ${summary.mismatches} mismatches`);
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
