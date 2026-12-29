import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { ProductSources } from "../../../lib/ProductSources";
import { makeShowcasePathsFromAppRoot } from "../../makeShowcasePathsFromAppRoot";

/** What one run of the server test may take from the cache or leave in it. */
export type OpenShowcaseBuildCache = {
  /**
   * What the server wrote while it made the restored build. Undefined when
   * the cache held no build of the same inputs, so the server has to build.
   */
  restoredOutput: string | undefined;
  /** Keeps the build now on disk, with what the server wrote making it. */
  save: (output: string) => Promise<void>;
};

const RECORD = "build-record.json";
const RecordSchema = z.object({ key: z.string(), output: z.string() });

/** Folders outside the app that its build never reads. */
const UNRELATED_FOLDERS = [
  ".github/",
  "agent-skills/",
  "docs/",
  "packages/lint/",
  "supabase/",
  "tests/",
];
const TEST_FILE = /\.test\.[cm]?[jt]sx?$/;

function _git({
  cwd,
  args,
}: Readonly<{ cwd: string; args: readonly string[] }>): string {
  return execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
}

function _isInput({
  file,
  app,
}: Readonly<{ file: string; app: string }>): boolean {
  const isUnrelated =
    UNRELATED_FOLDERS.some((folder) => {
      return file.startsWith(folder);
    }) ||
    (file.startsWith("apps/") && !file.startsWith(`${app}/`));
  // The server test's own folder decides what a saved build holds.
  const isOtherTest =
    TEST_FILE.test(file) && !file.startsWith(`${app}/scripts/showcase/`);
  return !isUnrelated && !isOtherTest;
}

/**
 * Hashes every file the site can depend on. Git's own hashes are used, so
 * tests that rewrite generated files at the same time cannot disturb it.
 */
function _makeKey(appRoot: string): string {
  const cwd = ProductSources.getProductRootFromProducerRoot(appRoot);
  const app = path.relative(cwd, appRoot).split(path.sep).join("/");
  const hash = createHash("sha256").update(
    [process.version, process.platform, process.arch].join(" "),
  );
  // Each entry is "<mode> <hash> <stage>\t<path>".
  _git({ cwd, args: ["ls-files", "--stage", "-z"] })
    .split("\0")
    .filter((entry) => {
      return entry && _isInput({ file: entry.split("\t")[1], app });
    })
    .forEach((entry) => {
      hash.update(`${entry}\0`);
    });
  // Edits that git has not recorded yet, which only a local run has.
  hash.update(
    _git({ cwd, args: ["diff", "--binary", "--no-ext-diff", "--no-color"] }),
  );
  return hash.digest("hex");
}

/** The folders a build writes, each beside its copy in the cache. */
function _listFolders({
  appRoot,
  directory,
}: Readonly<{ appRoot: string; directory: string }>): Array<{
  built: string;
  cached: string;
}> {
  const { site, product } = makeShowcasePathsFromAppRoot(appRoot);
  return [site, product].map((built) => {
    return { built, cached: path.join(directory, path.basename(built)) };
  });
}

async function _replace({
  from,
  to,
}: Readonly<{ from: string; to: string }>): Promise<void> {
  await fs.rm(to, { recursive: true, force: true });
  await fs.cp(from, to, { recursive: true });
}

async function _open({
  appRoot,
  directory,
}: Readonly<{
  appRoot: string;
  directory: string | undefined;
}>): Promise<OpenShowcaseBuildCache> {
  if (!directory) {
    return { restoredOutput: undefined, save: async () => {} };
  }
  const key = _makeKey(appRoot);
  const folders = _listFolders({ appRoot, directory });
  const recordFile = path.join(directory, RECORD);
  const record = await fs
    .readFile(recordFile, "utf8")
    .then((text) => {
      return RecordSchema.parse(JSON.parse(text));
    })
    .catch(() => {
      return undefined;
    });
  const save = async (output: string): Promise<void> => {
    await Promise.all(
      folders.map(({ built, cached }) => {
        return _replace({ from: built, to: cached });
      }),
    );
    // Written last, so a half-copied build is never restored.
    await fs.writeFile(recordFile, JSON.stringify({ key, output }));
  };
  if (record?.key === key) {
    await Promise.all(
      folders.map(({ built, cached }) => {
        return _replace({ from: cached, to: built });
      }),
    );
    return { restoredOutput: record.output, save };
  }
  // An empty folder tells CI that this run saved nothing.
  await fs.rm(directory, { recursive: true, force: true });
  await fs.mkdir(directory, { recursive: true });
  return { restoredOutput: undefined, save };
}

/**
 * Keeps the full showcase site between CI runs, so the server test builds it
 * again only when something the site depends on changed. Without a
 * `directory`, as in a local run, it keeps nothing and the server builds.
 */
export const ShowcaseBuildCache = {
  /**
   * Puts the saved build in place when it was made from the same inputs, and
   * otherwise empties the cache for the build this run makes.
   */
  open: _open,
};
