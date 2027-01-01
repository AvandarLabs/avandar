/** File-based conversion of synthetic page exports without a database. */
import { execFile } from "node:child_process";
import {
  mkdtemp,
  open,
  readFile,
  readdir,
  rm,
  stat,
  unlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DATASET_ID,
  makeChart,
  makeColumns,
  makeConfig,
  makeFilter,
  makeParagraph,
} from "@/views/DataPageView/conversion/__tests__/makeAvaPageConfigs";
import { runDryRun } from "../convertDataPagesDryRun";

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
    pages: configs.map((config, index) => {
      return {
        id: `page-${index}`,
        workspaceId: "workspace",
        name: `Page ${index}`,
        visibility: "draft",
        config,
      };
    }),
    datasetColumns: { [DATASET_ID]: ["county", "month", "cases"] },
  };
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

  it("refuses a JSON file without the expected export shape", async () => {
    const packageJsonPath = join(tempFolder, "package.json");
    const outFolder = join(tempFolder, "reports");
    await writeFile(
      packageJsonPath,
      JSON.stringify({ name: "example", version: "1.0.0" }),
    );

    await expect(
      runDryRun({ fromFile: packageJsonPath, outFolder }),
    ).rejects.toThrow("exportDataPages.sql");
    await expect(readdir(outFolder)).rejects.toHaveProperty("code", "ENOENT");
  });

  it("refuses a same-path report even when the export could change after stat", async () => {
    const original = await readFile(exportFile);
    const fromFile = join(tempFolder, REPORT_NAME);
    await writeFile(fromFile, original);
    const replacement = join(tempFolder, "replacement.json");
    await writeFile(
      replacement,
      JSON.stringify(_makeExport(SIMPLE_CONFIG, SIMPLE_CONFIG)),
    );
    const files =
      await vi.importActual<typeof import("node:fs/promises")>(
        "node:fs/promises",
      );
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
    const replacementContents = JSON.stringify(
      _makeExport(SIMPLE_CONFIG, SIMPLE_CONFIG),
    );
    await writeFile(replacement, replacementContents);
    const files =
      await vi.importActual<typeof import("node:fs/promises")>(
        "node:fs/promises",
      );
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
      content: [
        makeColumns({
          col1: [makeParagraph()],
          col2: [],
          col3: [makeChart({ id: "hidden" })],
        }),
      ],
    });
    await writeFile(
      exportFile,
      JSON.stringify(
        _makeExport({
          ...config,
          zones: { detached: [makeParagraph({ id: "detached" })] },
        }),
      ),
    );

    const { summary } = await runDryRun({ fromFile: exportFile });
    const report = await readFile(join(tempFolder, REPORT_NAME), "utf8");

    expect(summary).toEqual({ converted: 1, failed: 0, mismatches: 0 });
    expect(report).toContain(
      'Blocks before: {"Columns":1,"ParagraphBlock":2,"DataViz":1}',
    );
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
    expect(report).toContain(
      "Mismatch: Chart will-not-compare query was not compared",
    );
  });

  it("runs the script through Vite without accessing repository env files", async () => {
    const preload = join(tempFolder, "forbid-repository-env.cjs");
    // Run before vite-node imports Vite. Block its file probes so the test
    // detects attempted access even when the env files are missing.
    await writeFile(
      preload,
      `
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
    `,
    );
    const { stdout } = await promisify(execFile)(
      "pnpm",
      [
        "vite-script",
        "scripts/dataPages/convertDataPagesDryRun.ts",
        "--from-file",
        exportFile,
      ],
      {
        env: {
          ...process.env,
          NODE_OPTIONS: `--require ${JSON.stringify(preload)}`,
        },
      },
    );

    expect(stdout).toContain("1 converted, 0 failed, 0 mismatches");
    expect(await readdir(tempFolder)).toContain(REPORT_NAME);
  }, 30_000);
});
