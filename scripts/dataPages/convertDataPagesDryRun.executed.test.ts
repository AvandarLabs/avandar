/** File-based conversion of synthetic page exports without a database. */
import { execFile, execFileSync } from "node:child_process";
import {
  link,
  mkdir,
  mkdtemp,
  open,
  readFile,
  readdir,
  realpath,
  rm,
  stat,
  symlink,
  unlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { promisify } from "node:util";
import {
  DATASET_ID,
  makeChart,
  makeColumns,
  makeConfig,
  makeFilter,
  makeParagraph,
} from "@/views/DataPageView/conversion/fixtures/makeAvaPageConfigs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runDryRun } from "./convertDataPagesDryRun";

vi.mock("node:fs/promises", async (importOriginal) => {
  const files = await importOriginal<typeof import("node:fs/promises")>();
  return {
    ...files,
    open: vi.fn(files.open),
    stat: vi.fn(files.stat),
    unlink: vi.fn(files.unlink),
    writeFile: vi.fn(files.writeFile),
  };
});

const REPORT_NAME = "conversion-report.md";
const SIMPLE_CONFIG = makeConfig({ version: 5, content: [makeParagraph()] });

function _makeExport(...configs: unknown[]) {
  return {
    version: 1,
    pages: configs.map((config, index) => ({
      id: `page-${index}`,
      workspaceId: "workspace",
      name: `Page ${index}`,
      visibility: "draft",
      config,
    })),
    datasetColumns: { [DATASET_ID]: ["county", "month", "cases"] },
  };
}

async function _interceptReportWrites(options: Readonly<{
  onWrite: (file: string, contents: string, write: () => Promise<void>) => Promise<void>;
}>): Promise<void> {
  const files = await vi.importActual<typeof import("node:fs/promises")>("node:fs/promises");
  const { onWrite } = options;
  vi.mocked(writeFile).mockImplementation((file, contents, writeOptions) => {
    const write = () => files.writeFile(file, contents, writeOptions);
    return typeof file === "string" && basename(file) === REPORT_NAME
      ? onWrite(file, String(contents), write)
      : write();
  });
  vi.mocked(open).mockImplementation(async (file, flags, mode) => {
    const handle = await files.open(file, flags, mode);
    if (typeof file === "string" && basename(file) === REPORT_NAME) {
      const writeFileByHandle = handle.writeFile.bind(handle);
      vi.spyOn(handle, "writeFile").mockImplementation((contents, writeOptions) => {
        return onWrite(file, String(contents), () => writeFileByHandle(contents, writeOptions));
      });
    }
    return handle;
  });
}

describe("data page conversion dry run", () => {
  let tempFolder: string;
  let exportFile: string;

  beforeEach(async () => {
    tempFolder = await mkdtemp(join(tmpdir(), "data-pages-dry-run-"));
    exportFile = join(tempFolder, "export.json");
    await writeFile(exportFile, JSON.stringify(_makeExport(SIMPLE_CONFIG)));
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.mocked(open).mockReset();
    vi.mocked(stat).mockReset();
    vi.mocked(unlink).mockReset();
    vi.mocked(writeFile).mockReset();
    await rm(tempFolder, { recursive: true, force: true });
  });

  it("adds only the report beside the export and preserves the input bytes", async () => {
    const before = await readFile(exportFile);
    const { exitCode, summary } = await runDryRun({ fromFile: exportFile });

    expect(exitCode).toBe(0);
    expect(summary).toEqual({ converted: 1, failed: 0, mismatches: 0 });
    expect((await readdir(dirname(exportFile))).sort()).toEqual([
      REPORT_NAME,
      basename(exportFile),
    ]);
    expect(await readFile(exportFile)).toEqual(before);
  });

  it("reports pages after a failed conversion and exits with one", async () => {
    await writeFile(
      exportFile,
      JSON.stringify(_makeExport(SIMPLE_CONFIG, null, SIMPLE_CONFIG)),
    );
    const outFolder = join(tempFolder, "reports");
    const { exitCode, summary } = await runDryRun({ fromFile: exportFile, outFolder });
    const report = await readFile(join(outFolder, REPORT_NAME), "utf8");

    expect(summary).toEqual({ converted: 2, failed: 1, mismatches: 0 });
    expect(exitCode).toBe(1);
    expect(report).toContain("### Page 1 (page-1)\n- Outcome: failed");
    expect(report).toContain("### Page 2 (page-2)");
  });

  it("refuses a trackable report and allows an ignored report in another repository", async () => {
    const repository = join(tempFolder, "other-project");
    await mkdir(repository);
    execFileSync("git", ["-C", repository, "init", "-q"]);
    await writeFile(join(repository, ".gitignore"), "private/\n");
    const notes = join(repository, "notes");
    await expect(runDryRun({ fromFile: exportFile, outFolder: notes })).rejects.toThrow("Git");
    await expect(readdir(notes)).rejects.toHaveProperty("code", "ENOENT");
    const privateFolder = join(repository, "private", "reports");
    expect((await runDryRun({ fromFile: exportFile, outFolder: privateFolder })).exitCode).toBe(0);
    expect(await readdir(privateFolder)).toEqual([REPORT_NAME]);
  });

  it.each([
    { activeIgnores: false, succeeds: false },
    { activeIgnores: true, succeeds: true },
  ])("uses the selected global ignore profile (active ignores: $activeIgnores)", async ({ activeIgnores, succeeds }) => {
    const repository = join(tempFolder, "profile-project");
    const home = join(tempFolder, "home");
    await mkdir(repository);
    await mkdir(home);
    execFileSync("git", ["-C", repository, "init", "-q"]);
    const excludes = join(tempFolder, "global-excludes");
    const defaultConfig = join(home, ".gitconfig");
    const activeConfig = join(tempFolder, "active-gitconfig");
    await writeFile(excludes, `/${REPORT_NAME}\n`);
    await writeFile(defaultConfig, activeIgnores ? "" : `[core]\nexcludesFile = ${excludes}\n`);
    await writeFile(activeConfig, activeIgnores ? `[core]\nexcludesFile = ${excludes}\n` : "");
    vi.stubEnv("HOME", home);
    vi.stubEnv("XDG_CONFIG_HOME", join(tempFolder, "xdg"));
    vi.stubEnv("GIT_CONFIG_NOSYSTEM", "1");
    vi.stubEnv("GIT_CONFIG_GLOBAL", activeConfig);

    if (succeeds) {
      expect((await runDryRun({ fromFile: exportFile, outFolder: repository })).exitCode).toBe(0);
      expect(await readdir(repository)).toContain(REPORT_NAME);
    } else {
      await expect(runDryRun({ fromFile: exportFile, outFolder: repository })).rejects.toThrow("Git");
      expect(await readdir(repository)).not.toContain(REPORT_NAME);
    }
  }, 30_000);

  it("refuses injected Git config that cannot safely be assessed", async () => {
    const repository = join(tempFolder, "profile-project");
    await mkdir(repository);
    execFileSync("git", ["-C", repository, "init", "-q"]);
    await writeFile(join(repository, ".gitignore"), `/${REPORT_NAME}\n`);
    vi.stubEnv("GIT_CONFIG_COUNT", "1");
    vi.stubEnv("GIT_CONFIG_KEY_0", "core.excludesFile");
    vi.stubEnv("GIT_CONFIG_VALUE_0", "/dev/null");

    await expect(runDryRun({ fromFile: exportFile, outFolder: repository })).rejects.toThrow("Git");
    expect(await readdir(repository)).not.toContain(REPORT_NAME);
  });

  it("preserves a tracked report despite an ignored path and an alternate index", async () => {
    const repository = join(tempFolder, "other-project");
    await mkdir(repository);
    execFileSync("git", ["-C", repository, "init", "-q"]);
    const reportPath = join(repository, REPORT_NAME);
    const original = "Previous tracked report.";
    await writeFile(reportPath, original);
    execFileSync("git", ["-C", repository, "add", "--", REPORT_NAME]);
    await writeFile(join(repository, ".gitignore"), `/${REPORT_NAME}\n`);
    const alternateIndex = join(tempFolder, "empty-index");
    execFileSync("git", ["-C", repository, "read-tree", "--empty"], {
      env: { ...process.env, GIT_INDEX_FILE: alternateIndex },
    });
    vi.stubEnv("GIT_INDEX_FILE", alternateIndex);

    await expect(runDryRun({ fromFile: exportFile, outFolder: repository })).rejects.toThrow("Git");
    expect(await readFile(reportPath, "utf8")).toBe(original);
  });

  it("refuses an output directory symlink into a trackable location", async () => {
    const repository = join(tempFolder, "other-project");
    await mkdir(repository);
    execFileSync("git", ["-C", repository, "init", "-q"]);
    const shortcut = join(tempFolder, "shortcut");
    await symlink(repository, shortcut, "dir");

    await expect(runDryRun({ fromFile: exportFile, outFolder: shortcut })).rejects.toThrow("Git");
    expect(await readdir(repository)).toEqual([".git"]);
  });

  it("checks that staging is ignored before writing an exactly ignored report", async () => {
    const repository = join(tempFolder, "other-project");
    const outFolder = join(repository, "reports");
    await mkdir(outFolder, { recursive: true });
    execFileSync("git", ["-C", repository, "init", "-q"]);
    await writeFile(join(repository, ".gitignore"), `/reports/${REPORT_NAME}\n`);
    const canonicalFolder = await realpath(outFolder);
    let writes = 0;
    await _interceptReportWrites({
      onWrite: async (file, _contents, write) => {
        expect(dirname(dirname(file))).toBe(canonicalFolder);
        expect((await stat(dirname(file))).mode & 0o777).toBe(0o700);
        execFileSync("git", ["-C", repository, "check-ignore", "-q", "--", file]);
        writes += 1;
        await write();
      },
    });

    const { exitCode, reportPath } = await runDryRun({ fromFile: exportFile, outFolder });

    expect(exitCode).toBe(0);
    expect(writes).toBe(1);
    expect(await readdir(outFolder)).toEqual([REPORT_NAME]);
    expect(await readFile(reportPath, "utf8")).toContain("1 pages");
    expect((await stat(reportPath)).mode & 0o777).toBe(0o600);
  });

  it("publishes one complete report when overlapping writes have different lengths", async () => {
    const longExport = join(tempFolder, "long.json");
    await writeFile(longExport, JSON.stringify(_makeExport(SIMPLE_CONFIG, SIMPLE_CONFIG)));
    const shortExample = await runDryRun({ fromFile: exportFile, outFolder: join(tempFolder, "short") });
    const longExample = await runDryRun({ fromFile: longExport, outFolder: join(tempFolder, "long") });
    const reports = await Promise.all(
      [shortExample.reportPath, longExample.reportPath].map((file) => readFile(file, "utf8")),
    );
    const normalize = (report: string): string => report.replace(/Generated [^\n]+/, "Generated.");
    const shorterReady = Promise.withResolvers<void>();
    const longerWritten = Promise.withResolvers<void>();
    await _interceptReportWrites({
      onWrite: async (_file, contents, write) => {
        // The short write is ready before the long write starts, but its
        // bytes go out last. In-place writes would leave a stale tail.
        if (contents.includes("2 pages. Generated")) {
          await shorterReady.promise;
          try {
            await write();
          } finally {
            longerWritten.resolve();
          }
        } else {
          shorterReady.resolve();
          await longerWritten.promise;
          await write();
        }
      },
    });
    const outFolder = join(tempFolder, "concurrent");
    const [shortRun, longRun] = await Promise.all([
      runDryRun({ fromFile: exportFile, outFolder }),
      runDryRun({ fromFile: longExport, outFolder }),
    ]);

    expect([shortRun.exitCode, longRun.exitCode]).toEqual([0, 0]);
    expect(reports.map(normalize)).toContain(normalize(await readFile(shortRun.reportPath, "utf8")));
    expect(await readdir(outFolder)).toEqual([REPORT_NAME]);
  });

  it("preserves the previous report when writing its replacement fails partway", async () => {
    const previous = await runDryRun({ fromFile: exportFile });
    const before = await readFile(previous.reportPath);
    const files = await vi.importActual<typeof import("node:fs/promises")>("node:fs/promises");
    await _interceptReportWrites({
      onWrite: async (path) => {
        await files.writeFile(path, "Partial report");
        throw new Error("Simulated write failure");
      },
    });

    await expect(runDryRun({ fromFile: exportFile })).rejects.toThrow("Simulated write failure");
    expect(await readFile(previous.reportPath)).toEqual(before);
    expect((await readdir(tempFolder)).sort()).toEqual([REPORT_NAME, basename(exportFile)]);
  });

  it("leaves a staged report Git-ignored when its unlink fails", async () => {
    const repository = join(tempFolder, "other-project");
    await mkdir(repository);
    execFileSync("git", ["-C", repository, "init", "-q"]);
    await writeFile(join(repository, ".gitignore"), `/${REPORT_NAME}\n`);
    let stagedReport = "";
    await _interceptReportWrites({
      onWrite: async (file, _contents, write) => {
        stagedReport = file;
        await write();
        throw new Error("Simulated write failure");
      },
    });
    vi.mocked(unlink).mockRejectedValueOnce(
      Object.assign(new Error("Permission denied"), { code: "EACCES" }),
    );

    await expect(runDryRun({ fromFile: exportFile, outFolder: repository })).rejects.toThrow(
      "Could not remove the staged conversion report",
    );

    expect(vi.mocked(unlink)).toHaveBeenCalledWith(stagedReport);
    expect((await stat(stagedReport)).isFile()).toBe(true);
    expect((await stat(dirname(stagedReport))).mode & 0o777).toBe(0o700);
    execFileSync("git", ["-C", repository, "check-ignore", "-q", "--", stagedReport]);
  });

  it.each([
    { name: "hard link", createLink: link },
    { name: "symbolic link", createLink: symlink },
  ])("refuses an ignored report that is a $name to a trackable file", async ({ createLink }) => {
    const repository = join(tempFolder, "other-project");
    await mkdir(repository);
    execFileSync("git", ["-C", repository, "init", "-q"]);
    await writeFile(join(repository, ".gitignore"), `/${REPORT_NAME}\n`);
    const target = join(repository, "notes.md");
    await writeFile(target, "Original notes.");
    await createLink(target, join(repository, REPORT_NAME));

    await expect(runDryRun({ fromFile: exportFile, outFolder: repository })).rejects.toThrow("link");
    expect(await readFile(target, "utf8")).toBe("Original notes.");
  });

  it("refuses a JSON file without the expected export shape", async () => {
    const packageJsonPath = join(tempFolder, "package.json");
    const outFolder = join(tempFolder, "reports");
    await writeFile(packageJsonPath, JSON.stringify({ name: "example", version: "1.0.0" }));

    await expect(runDryRun({ fromFile: packageJsonPath, outFolder })).rejects.toThrow("exportDataPages.sql");
    await expect(readdir(outFolder)).rejects.toHaveProperty("code", "ENOENT");
  });

  it("refuses a same-path report even when the export could change after stat", async () => {
    const original = await readFile(exportFile);
    const fromFile = join(tempFolder, REPORT_NAME);
    await writeFile(fromFile, original);
    const replacement = join(tempFolder, "replacement.json");
    await writeFile(replacement, JSON.stringify(_makeExport(SIMPLE_CONFIG, SIMPLE_CONFIG)));
    const files = await vi.importActual<typeof import("node:fs/promises")>("node:fs/promises");
    vi.mocked(stat).mockImplementationOnce(async (file) => {
      const previous = await files.stat(file);
      await files.rename(replacement, fromFile);
      return previous;
    });

    await expect(runDryRun({ fromFile })).rejects.toThrow("export");
    expect(await readFile(fromFile)).toEqual(original);
  });

  it("reads the opened export when its path is replaced after stat", async () => {
    const replacement = join(tempFolder, "replacement.json");
    const replacementContents = JSON.stringify(_makeExport(SIMPLE_CONFIG, SIMPLE_CONFIG));
    await writeFile(replacement, replacementContents);
    const files = await vi.importActual<typeof import("node:fs/promises")>("node:fs/promises");
    const replaceAfterStat = async <T>(metadata: T): Promise<T> => {
      await files.rename(replacement, exportFile);
      return metadata;
    };
    vi.mocked(stat).mockImplementationOnce(async (file) => {
      return replaceAfterStat(await files.stat(file));
    });
    vi.mocked(open).mockImplementationOnce(async (file, flags, mode) => {
      const handle = await files.open(file, flags, mode);
      const getStats = handle.stat.bind(handle);
      vi.spyOn(handle, "stat").mockImplementationOnce(async () => {
        return replaceAfterStat(await getStats());
      });
      return handle;
    });

    const { summary } = await runDryRun({ fromFile: exportFile });

    expect(summary.converted).toBe(1);
    expect(await readFile(exportFile, "utf8")).toBe(replacementContents);
  });

  it("counts hidden and detached blocks before conversion", async () => {
    const config = makeConfig({
      version: 5,
      content: [makeColumns({
        col1: [makeParagraph()],
        col2: [],
        col3: [makeChart({ id: "hidden" })],
      })],
    });
    await writeFile(exportFile, JSON.stringify(_makeExport({
      ...config,
      zones: { detached: [makeParagraph({ id: "detached" })] },
    })));

    const { summary } = await runDryRun({ fromFile: exportFile });
    const report = await readFile(join(tempFolder, REPORT_NAME), "utf8");

    expect(summary).toEqual({ converted: 1, failed: 0, mismatches: 0 });
    expect(report).toContain('Blocks before: {"Columns":1,"ParagraphBlock":2,"DataViz":1}');
    expect(report).toContain("Outcome: something_lost");
  });

  it("reports a chart it could not compare separately from conversion failures", async () => {
    const config = makeConfig({
      version: 5,
      content: [
        makeFilter({ columnName: "county" }),
        makeChart({ id: "will-not-compare", rawSql: "DELETE FROM things" }),
      ],
    });
    await writeFile(exportFile, JSON.stringify(_makeExport(config)));

    const { summary } = await runDryRun({ fromFile: exportFile });
    const report = await readFile(join(tempFolder, REPORT_NAME), "utf8");

    expect(summary).toMatchObject({ converted: 1, failed: 0 });
    expect(summary.mismatches).toBeGreaterThan(0);
    expect(report).toContain("Mismatch: Chart will-not-compare query was not compared");
  });

  it("runs the script through Vite without accessing repository env files", async () => {
    const preload = join(tempFolder, "forbid-repository-env.cjs");
    // Run before vite-node imports Vite. Block its file probes so the test
    // detects attempted access even when the env files are missing.
    await writeFile(preload, `
      const fs = require("node:fs");
      const path = require("node:path");
      const { syncBuiltinESMExports } = require("node:module");
      if (path.basename(process.argv[1] ?? "") === "vite-node.mjs") {
        for (const method of ["statSync", "readFileSync"]) {
          const original = fs[method];
          fs[method] = (filename, ...args) => {
            if (typeof filename === "string") {
              const relative = path.relative(process.cwd(), filename);
              if (relative === ".env" || (
                path.dirname(relative) === "." && relative.startsWith(".env.")
              )) {
                process.stderr.write("Vite accessed a repository env file\\n");
                process.exit(65);
              }
            }
            return original(filename, ...args);
          };
        }
        syncBuiltinESMExports();
      }
    `);
    const { stdout } = await promisify(execFile)("pnpm", [
      "vite-script",
      "scripts/dataPages/convertDataPagesDryRun.ts",
      "--from-file",
      exportFile,
    ], { env: { ...process.env, NODE_OPTIONS: `--require ${JSON.stringify(preload)}` } });

    expect(stdout).toContain("1 converted, 0 failed, 0 mismatches");
    expect(await readdir(tempFolder)).toContain(REPORT_NAME);
  }, 30_000);
});
