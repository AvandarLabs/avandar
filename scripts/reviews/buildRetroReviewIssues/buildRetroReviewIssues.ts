import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { createInterface } from "node:readline/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  createRetroReviewIssueFromFeature,
  FEATURE_LOG_PATH,
  getFeaturesFromFeatureLog,
  getFeaturesInReviewOrder,
  getFlagWithoutValue,
  getLeftoverDraftNames,
  getReviewTierFromSection,
  REVIEW_TIERS,
} from "./retroReviewDraftHelpers";
import type {
  RetroReviewIssue,
  ReviewFeature,
  ReviewTier,
} from "./retroReviewDraftHelpers";

export {
  createRetroReviewIssueFromFeature,
  getFeaturesFromFeatureLog,
  getFeaturesInReviewOrder,
  getFlagWithoutValue,
  getLeftoverDraftNames,
  getReviewTierFromSection,
};
export type { RetroReviewIssue, ReviewFeature, ReviewTier };

/** A commit ID: 7 to 40 lowercase hexadecimal characters. */
const COMMIT_SHA_REGEX = /^[0-9a-f]{7,40}$/;

const DEFAULT_OUT_DIR = ".temp/retro-review-issues";
const SCRIPT_PATH =
  "scripts/reviews/buildRetroReviewIssues/buildRetroReviewIssues.ts";

const USAGE = `Writes one GitHub issue draft per feature of the feature log, for the
retroactive review. Creates nothing on GitHub.

Usage:
  node ${SCRIPT_PATH} --sha <commit> [--out <dir>]
  node ${SCRIPT_PATH} -h | --help

Options:
  --sha <commit>  The commit every link in the drafts is pinned to: 7 to 40
                  lowercase hex characters. Required. Prompted for when
                  missing and a terminal is attached.
  --out <dir>     Where to write F<n>.json per feature plus order.md. The
                  folder must not hold drafts from an earlier run.
                  Default: ${DEFAULT_OUT_DIR}
  -h, --help      Print this help and exit.

Examples:
  node ${SCRIPT_PATH} --sha "$(git rev-parse HEAD)"
  node ${SCRIPT_PATH} --sha "$(git rev-parse origin/develop)" \\
    --out .temp/retro-review-issues

Run it with node, not pnpm vite-script: vite-node hides the script's path
from process.argv, so the script cannot tell it is the entry point and
does nothing. Prints the output directory on stdout. Progress goes to
stderr.`;

/** Lists a folder's file names, or none when the folder does not exist. */
async function _getFileNamesInDir(dir: string): Promise<readonly string[]> {
  try {
    return await readdir(dir);
  } catch (error: unknown) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      return [];
    }
    throw error;
  }
}

/** Colors a line for stderr, or leaves it plain when color is off. */
function _paint({
  colorCode,
  text,
}: {
  colorCode: string;
  text: string;
}): string {
  const isColorOn =
    process.stderr.isTTY === true &&
    !process.env.NO_COLOR &&
    process.env.TERM !== "dumb";
  return isColorOn ? `\u001b[${colorCode}m${text}\u001b[0m` : text;
}

/** Prints an error and the step that fixes it, on stderr. */
function _printError({ message, fix }: { message: string; fix: string }): void {
  console.error(
    _paint({ colorCode: "31", text: `❌ buildRetroReviewIssues: ${message}` }),
  );
  console.error(_paint({ colorCode: "33", text: `  ⚠️ ${fix}` }));
}

/** Gets the value after a flag, or undefined when the flag is absent. */
function _getFlagValue({
  args,
  flag,
}: {
  args: readonly string[];
  flag: string;
}): string | undefined {
  const flagIndex = args.indexOf(flag);
  return flagIndex === -1 ? undefined : args[flagIndex + 1];
}

/** Asks for the commit and folder the flags left out, when on a terminal. */
async function _promptForMissingValues(
  options: Readonly<{ sha?: string; outDir?: string }>,
): Promise<Readonly<{ sha?: string; outDir?: string }>> {
  if (options.sha !== undefined || process.stdin.isTTY !== true) {
    return options;
  }
  const prompt = createInterface({
    input: process.stdin,
    output: process.stderr,
  });
  try {
    const sha = (await prompt.question("Commit to pin the drafts to: ")).trim();
    const typedOutDir = (
      await prompt.question(`Output folder [${options.outDir}]: `)
    ).trim();
    return { sha, outDir: typedOutDir === "" ? options.outDir : typedOutDir };
  } finally {
    prompt.close();
  }
}

/** Builds order.md: the features under one heading per tier, in order. */
function _buildOrderMarkdown({
  features,
  pinnedSha,
}: {
  features: readonly ReviewFeature[];
  pinnedSha: string;
}): string {
  const tierLines = REVIEW_TIERS.flatMap((tier) => {
    const tierFeatures = features.filter((feature) => {
      return getReviewTierFromSection(feature.section) === tier;
    });
    return [
      `## ${tier} (${tierFeatures.length})`,
      "",
      ...tierFeatures.map((feature) => {
        return `- ${feature.id}: ${feature.title} (${feature.id}.json)`;
      }),
      "",
    ];
  });
  return [
    "# Retroactive review order",
    "",
    `Pinned commit: ${pinnedSha}. Create the issues from top to bottom.`,
    "",
    ...tierLines,
  ].join("\n");
}

/** Writes one F<n>.json per feature, plus order.md, into the folder. */
async function _writeDrafts(
  options: Readonly<{
    features: readonly ReviewFeature[];
    pinnedSha: string;
    outDir: string;
  }>,
): Promise<void> {
  const { features, pinnedSha, outDir } = options;
  await mkdir(outDir, { recursive: true });
  await Promise.all(
    features.map((feature) => {
      const issue = createRetroReviewIssueFromFeature({ feature, pinnedSha });
      return writeFile(
        path.join(outDir, `${feature.id}.json`),
        `${JSON.stringify(issue, undefined, 2)}\n`,
      );
    }),
  );
  await writeFile(
    path.join(outDir, "order.md"),
    _buildOrderMarkdown({ features, pinnedSha }),
  );
}

/**
 * Reads the commit and output folder from the flags, or from prompts on a
 * terminal. Prints the problem and returns undefined when a flag has no
 * value, the commit is not a commit ID, or the folder holds an earlier
 * run's drafts.
 */
async function _getRunOptions(
  args: readonly string[],
): Promise<Readonly<{ sha: string; outDir: string }> | undefined> {
  const flagWithoutValue = getFlagWithoutValue(args);
  if (flagWithoutValue !== undefined) {
    console.error(USAGE);
    _printError({
      message: `${flagWithoutValue} needs a value.`,
      fix: `Put the value right after ${flagWithoutValue}, or leave the flag out.`,
    });
    return undefined;
  }
  const { sha, outDir = DEFAULT_OUT_DIR } = await _promptForMissingValues({
    sha: _getFlagValue({ args, flag: "--sha" }),
    outDir: _getFlagValue({ args, flag: "--out" }) ?? DEFAULT_OUT_DIR,
  });
  if (sha === undefined || !COMMIT_SHA_REGEX.test(sha)) {
    console.error(USAGE);
    _printError({
      message: `--sha must be a commit ID, got ${JSON.stringify(sha ?? "")}.`,
      fix: `Retry with --sha "$(git rev-parse HEAD)".`,
    });
    return undefined;
  }
  const leftoverDraftNames = getLeftoverDraftNames(
    await _getFileNamesInDir(outDir),
  );
  if (leftoverDraftNames.length > 0) {
    _printError({
      message: `${outDir} already holds ${leftoverDraftNames.length} files from an earlier run.`,
      fix: "Retry with --out <a new folder>, or delete the old F<n>.json files and order.md first.",
    });
    return undefined;
  }
  return { sha, outDir };
}

/**
 * The script's entry point. It reads the feature log beside this script and
 * writes the review issue drafts that the runbook's publishing prompt later
 * turns into GitHub issues. It creates nothing on GitHub itself. Run it with
 * `node`, not `pnpm vite-script`: vite-node hides the script's path from
 * `process.argv`, so the entry-point check below never calls this function.
 */
async function _main(): Promise<number> {
  const args = process.argv.slice(2);
  if (args.includes("-h") || args.includes("--help")) {
    console.log(USAGE);
    return 0;
  }
  const runOptions = await _getRunOptions(args);
  if (runOptions === undefined) {
    return 1;
  }
  const { sha, outDir } = runOptions;
  const logPath = fileURLToPath(
    new URL(`../../../${FEATURE_LOG_PATH}`, import.meta.url),
  );
  console.error(`Reading ${FEATURE_LOG_PATH}...`);
  const features = getFeaturesInReviewOrder(
    getFeaturesFromFeatureLog(await readFile(logPath, "utf8")),
  );
  console.error(`Writing ${features.length} issue drafts to ${outDir}...`);
  await _writeDrafts({ features, pinnedSha: sha, outDir });
  console.error(
    _paint({
      colorCode: "32",
      text: `✅ Wrote ${features.length} drafts and order.md. Nothing was created on GitHub.`,
    }),
  );
  console.log(outDir);
  return 0;
}

if (
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  _main().then(
    (exitCode) => {
      process.exitCode = exitCode;
    },
    (error: unknown) => {
      _printError({
        message: error instanceof Error ? error.message : String(error),
        fix: "Check that the feature log exists and the output folder is writable.",
      });
      process.exitCode = 1;
    },
  );
}
