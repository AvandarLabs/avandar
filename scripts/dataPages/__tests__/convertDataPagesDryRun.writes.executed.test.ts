/** File-based conversion of synthetic page exports without a database. */
import { execFileSync } from "node:child_process";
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
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DATASET_ID,
  makeConfig,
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

async function _interceptReportWrites(
  onWrite: (
    file: string,
    contents: string,
    write: () => Promise<void>,
  ) => Promise<void>,
): Promise<void> {
  const files =
    await vi.importActual<typeof import("node:fs/promises")>(
      "node:fs/promises",
    );
  vi.mocked(writeFile).mockImplementation((file, contents, writeOptions) => {
    const write = () => {
      return files.writeFile(file, contents, writeOptions);
    };
    return typeof file === "string" && basename(file) === REPORT_NAME
      ? onWrite(file, String(contents), write)
      : write();
  });
  vi.mocked(open).mockImplementation(async (file, flags, mode) => {
    const handle = await files.open(file, flags, mode);
    if (typeof file === "string" && basename(file) === REPORT_NAME) {
      const writeFileByHandle = handle.writeFile.bind(handle);
      vi.spyOn(handle, "writeFile").mockImplementation(
        (contents, writeOptions) => {
          return onWrite(file, String(contents), () => {
            return writeFileByHandle(contents, writeOptions);
          });
        },
      );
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

  it("checks that staging is ignored before writing an exactly ignored report", async () => {
    const repository = join(tempFolder, "other-project");
    const outFolder = join(repository, "reports");
    await mkdir(outFolder, { recursive: true });
    execFileSync("git", ["-C", repository, "init", "-q"]);
    await writeFile(
      join(repository, ".gitignore"),
      `/reports/${REPORT_NAME}\n`,
    );
    const canonicalFolder = await realpath(outFolder);
    let writes = 0;
    await _interceptReportWrites(async (file, _contents, write) => {
      expect(dirname(dirname(file))).toBe(canonicalFolder);
      expect((await stat(dirname(file))).mode & 0o777).toBe(0o700);
      execFileSync("git", ["-C", repository, "check-ignore", "-q", "--", file]);
      writes += 1;
      await write();
    });

    const { exitCode, reportPath } = await runDryRun({
      fromFile: exportFile,
      outFolder,
    });

    expect(exitCode).toBe(0);
    expect(writes).toBe(1);
    expect(await readdir(outFolder)).toEqual([REPORT_NAME]);
    expect(await readFile(reportPath, "utf8")).toContain("1 pages");
    expect((await stat(reportPath)).mode & 0o777).toBe(0o600);
  });

  it("publishes one complete report when overlapping writes have different lengths", async () => {
    const longExport = join(tempFolder, "long.json");
    await writeFile(
      longExport,
      JSON.stringify(_makeExport(SIMPLE_CONFIG, SIMPLE_CONFIG)),
    );
    const shortExample = await runDryRun({
      fromFile: exportFile,
      outFolder: join(tempFolder, "short"),
    });
    const longExample = await runDryRun({
      fromFile: longExport,
      outFolder: join(tempFolder, "long"),
    });
    const reports = await Promise.all(
      [shortExample.reportPath, longExample.reportPath].map((file) => {
        return readFile(file, "utf8");
      }),
    );
    const normalize = (report: string): string => {
      return report.replace(/Generated [^\n]+/, "Generated.");
    };
    const shorterReady = Promise.withResolvers<void>();
    const longerWritten = Promise.withResolvers<void>();
    await _interceptReportWrites(async (_file, contents, write) => {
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
    });
    const outFolder = join(tempFolder, "concurrent");
    const [shortRun, longRun] = await Promise.all([
      runDryRun({ fromFile: exportFile, outFolder }),
      runDryRun({ fromFile: longExport, outFolder }),
    ]);

    expect([shortRun.exitCode, longRun.exitCode]).toEqual([0, 0]);
    expect(reports.map(normalize)).toContain(
      normalize(await readFile(shortRun.reportPath, "utf8")),
    );
    expect(await readdir(outFolder)).toEqual([REPORT_NAME]);
  });

  it("preserves the previous report when writing its replacement fails partway", async () => {
    const previous = await runDryRun({ fromFile: exportFile });
    const before = await readFile(previous.reportPath);
    const files =
      await vi.importActual<typeof import("node:fs/promises")>(
        "node:fs/promises",
      );
    await _interceptReportWrites(async (path) => {
      await files.writeFile(path, "Partial report");
      throw new Error("Simulated write failure");
    });

    await expect(runDryRun({ fromFile: exportFile })).rejects.toThrow(
      "Simulated write failure",
    );
    expect(await readFile(previous.reportPath)).toEqual(before);
    expect((await readdir(tempFolder)).sort()).toEqual([
      REPORT_NAME,
      basename(exportFile),
    ]);
  });

  it("leaves a staged report Git-ignored when its unlink fails", async () => {
    const repository = join(tempFolder, "other-project");
    await mkdir(repository);
    execFileSync("git", ["-C", repository, "init", "-q"]);
    await writeFile(join(repository, ".gitignore"), `/${REPORT_NAME}\n`);
    let stagedReport = "";
    await _interceptReportWrites(async (file, _contents, write) => {
      stagedReport = file;
      await write();
      throw new Error("Simulated write failure");
    });
    vi.mocked(unlink).mockRejectedValueOnce(
      Object.assign(new Error("Permission denied"), { code: "EACCES" }),
    );

    await expect(
      runDryRun({ fromFile: exportFile, outFolder: repository }),
    ).rejects.toThrow("Could not remove the staged conversion report");

    expect(vi.mocked(unlink)).toHaveBeenCalledWith(stagedReport);
    expect((await stat(stagedReport)).isFile()).toBe(true);
    expect((await stat(dirname(stagedReport))).mode & 0o777).toBe(0o700);
    execFileSync("git", [
      "-C",
      repository,
      "check-ignore",
      "-q",
      "--",
      stagedReport,
    ]);
  });

  it.each([
    { name: "hard link", createLink: link },
    { name: "symbolic link", createLink: symlink },
  ])(
    "refuses an ignored report that is a $name to a trackable file",
    async ({ createLink }) => {
      const repository = join(tempFolder, "other-project");
      await mkdir(repository);
      execFileSync("git", ["-C", repository, "init", "-q"]);
      await writeFile(join(repository, ".gitignore"), `/${REPORT_NAME}\n`);
      const target = join(repository, "notes.md");
      await writeFile(target, "Original notes.");
      await createLink(target, join(repository, REPORT_NAME));

      await expect(
        runDryRun({ fromFile: exportFile, outFolder: repository }),
      ).rejects.toThrow("link");
      expect(await readFile(target, "utf8")).toBe("Original notes.");
    },
  );
});
