/** File-based conversion of synthetic page exports without a database. */
import { execFileSync } from "node:child_process";
import {
  mkdir,
  mkdtemp,
  open,
  readFile,
  readdir,
  rm,
  stat,
  symlink,
  unlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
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

  it("refuses a trackable report and allows an ignored report in another repository", async () => {
    const repository = join(tempFolder, "other-project");
    await mkdir(repository);
    execFileSync("git", ["-C", repository, "init", "-q"]);
    await writeFile(join(repository, ".gitignore"), "private/\n");
    const notes = join(repository, "notes");
    await expect(
      runDryRun({ fromFile: exportFile, outFolder: notes }),
    ).rejects.toThrow("Git");
    await expect(readdir(notes)).rejects.toHaveProperty("code", "ENOENT");
    const privateFolder = join(repository, "private", "reports");
    expect(
      (await runDryRun({ fromFile: exportFile, outFolder: privateFolder }))
        .exitCode,
    ).toBe(0);
    expect(await readdir(privateFolder)).toEqual([REPORT_NAME]);
  });

  it.each([
    { activeIgnores: false, succeeds: false },
    { activeIgnores: true, succeeds: true },
  ])(
    "uses the selected global ignore profile (active ignores: $activeIgnores)",
    async ({ activeIgnores, succeeds }) => {
      const repository = join(tempFolder, "profile-project");
      const home = join(tempFolder, "home");
      await mkdir(repository);
      await mkdir(home);
      execFileSync("git", ["-C", repository, "init", "-q"]);
      const excludes = join(tempFolder, "global-excludes");
      const defaultConfig = join(home, ".gitconfig");
      const activeConfig = join(tempFolder, "active-gitconfig");
      await writeFile(excludes, `/${REPORT_NAME}\n`);
      await writeFile(
        defaultConfig,
        activeIgnores ? "" : `[core]\nexcludesFile = ${excludes}\n`,
      );
      await writeFile(
        activeConfig,
        activeIgnores ? `[core]\nexcludesFile = ${excludes}\n` : "",
      );
      vi.stubEnv("HOME", home);
      vi.stubEnv("XDG_CONFIG_HOME", join(tempFolder, "xdg"));
      vi.stubEnv("GIT_CONFIG_NOSYSTEM", "1");
      vi.stubEnv("GIT_CONFIG_GLOBAL", activeConfig);

      if (succeeds) {
        expect(
          (await runDryRun({ fromFile: exportFile, outFolder: repository }))
            .exitCode,
        ).toBe(0);
        expect(await readdir(repository)).toContain(REPORT_NAME);
      } else {
        await expect(
          runDryRun({ fromFile: exportFile, outFolder: repository }),
        ).rejects.toThrow("Git");
        expect(await readdir(repository)).not.toContain(REPORT_NAME);
      }
    },
    30_000,
  );

  it("refuses injected Git config that cannot safely be assessed", async () => {
    const repository = join(tempFolder, "profile-project");
    await mkdir(repository);
    execFileSync("git", ["-C", repository, "init", "-q"]);
    await writeFile(join(repository, ".gitignore"), `/${REPORT_NAME}\n`);
    vi.stubEnv("GIT_CONFIG_COUNT", "1");
    vi.stubEnv("GIT_CONFIG_KEY_0", "core.excludesFile");
    vi.stubEnv("GIT_CONFIG_VALUE_0", "/dev/null");

    await expect(
      runDryRun({ fromFile: exportFile, outFolder: repository }),
    ).rejects.toThrow("Git");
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

    await expect(
      runDryRun({ fromFile: exportFile, outFolder: repository }),
    ).rejects.toThrow("Git");
    expect(await readFile(reportPath, "utf8")).toBe(original);
  });

  it("refuses an output directory symlink into a trackable location", async () => {
    const repository = join(tempFolder, "other-project");
    await mkdir(repository);
    execFileSync("git", ["-C", repository, "init", "-q"]);
    const shortcut = join(tempFolder, "shortcut");
    await symlink(repository, shortcut, "dir");

    await expect(
      runDryRun({ fromFile: exportFile, outFolder: shortcut }),
    ).rejects.toThrow("Git");
    expect(await readdir(repository)).toEqual([".git"]);
  });
});
