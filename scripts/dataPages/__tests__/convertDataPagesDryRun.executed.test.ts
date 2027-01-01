/** File-based conversion of synthetic page exports without a database. */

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
import { basename, dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DATASET_ID,
  makeChart,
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

  it("rates a page with a cleared drawing binding as something lost", async () => {
    const chart = makeChart({
      columnBindings: {
        version: 1,
        scopeKey: "chart",
        sqlKey: "SELECT 'private' AS other",
        columns: [{ id: "month-id", name: "other", dataType: "varchar" }],
      },
    });
    await writeFile(
      exportFile,
      JSON.stringify(
        _makeExport(
          makeConfig({
            version: 5,
            content: [chart],
          }),
        ),
      ),
    );
    const { summary } = await runDryRun({ fromFile: exportFile });
    const report = await readFile(join(tempFolder, REPORT_NAME), "utf8");

    expect(summary.mismatches).toBe(0);
    expect(report).toContain("### Page 0 (page-0)\n- Outcome: something_lost");
    expect(report).not.toContain("private");
  });

  it("keeps select filters without changed defaults out of the chart numbers table", async () => {
    const charts = ["first", "second", "third"].map((id) => {
      return makeChart({
        id,
        version: 0,
        vizType: "table",
        vizConfig: { vizType: "table" },
        rawSql: `SELECT county, sum(cases) AS cases FROM "${DATASET_ID}" GROUP BY county`,
      });
    });
    const config = makeConfig({
      version: 5,
      content: [makeFilter({ defaultValue: "" }), ...charts],
    });
    await writeFile(exportFile, JSON.stringify(_makeExport(config)));

    const { summary } = await runDryRun({ fromFile: exportFile });
    const report = await readFile(join(tempFolder, REPORT_NAME), "utf8");
    const numbersTable = report
      .split("## Charts whose numbers may change")[1]
      ?.split("## Charts that stop following a filter")[0]
      ?.trim();

    expect(summary.mismatches).toBe(0);
    expect(report).toContain("### Page 0 (page-0)\n- Outcome: looks_different");
    expect(report).toMatch(
      /ignore spaces around stored values.*export contains no stored values/,
    );
    expect(numbersTable).toBe("| Page | Chart | Detail |\n| --- | --- | --- |");
  });

  it("rates an empty-question chart with discarded SQL as something lost", async () => {
    const config = makeConfig({
      version: 5,
      content: [makeChart({ id: "unnamed", prompt: "" })],
    });
    await writeFile(exportFile, JSON.stringify(_makeExport(config)));

    const { summary } = await runDryRun({ fromFile: exportFile });
    const report = await readFile(join(tempFolder, REPORT_NAME), "utf8");

    expect(summary).toEqual({ converted: 1, failed: 0, mismatches: 0 });
    expect(report).toContain("### Page 0 (page-0)\n- Outcome: something_lost");
    expect(report).toContain("chart_query_removed (unnamed)");
    expect(report).not.toContain("- Mismatch:");
  });

  it("reports pages after a failed conversion and exits with one", async () => {
    await writeFile(
      exportFile,
      JSON.stringify(_makeExport(SIMPLE_CONFIG, null, SIMPLE_CONFIG)),
    );
    const outFolder = join(tempFolder, "reports");
    const { exitCode, summary } = await runDryRun({
      fromFile: exportFile,
      outFolder,
    });
    const report = await readFile(join(outFolder, REPORT_NAME), "utf8");

    expect(summary).toEqual({ converted: 2, failed: 1, mismatches: 0 });
    expect(exitCode).toBe(1);
    expect(report).toContain("### Page 1 (page-1)\n- Outcome: failed");
    expect(report).toContain("### Page 2 (page-2)");
  });
});
