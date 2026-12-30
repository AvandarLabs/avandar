import {
  CONFIG,
  COPIED_KEYS,
  MAP_FILE,
  PAGES,
  PUBLIC_FILE,
  setUpCopyFiles,
} from "@ava-cli/DataPagesCli/CopyFilesCli/runCopyFiles/__tests__/runCopyFiles.testFixtures";
import { describe, expect, it } from "vitest";

const CALL_FAILED =
  "Next: fix what the line names, then run this again. It continues from " +
  "what is already stored.";
const OUTDATED = "published/data-pages/gone/revisions/r1/datasets/x.parquet";

describe("runCopyFiles, what to do about a problem", () => {
  it("says it after a file that is gone", async () => {
    const { run, state } = setUpCopyFiles({ openFolder: "data-pages" });
    state.files.delete(`published/dashboards/${MAP_FILE}`);

    await run({ mode: "copy" });

    expect(state.lines).toContain(
      "Next: publish that page again, or put the file back at the same " +
        "path under data-pages/. Then run this again.",
    );
  });

  it("says it once for each kind of problem", async () => {
    const { run, state } = setUpCopyFiles({ openFolder: "data-pages" });
    state.blocked.add(MAP_FILE);
    state.blocked.add(PUBLIC_FILE);

    await run({ mode: "copy" });

    expect(
      state.lines.filter((line) => {
        return line.startsWith("Next: ");
      }),
    ).toEqual([
      "Next: check that the file is there and that the database has its " +
        "storage rules, then run this again.",
    ]);
  });

  it("says it after a clean-up before the database change", async () => {
    const { run, state } = setUpCopyFiles();

    await run({ mode: "cleanUp" });

    expect(state.lines).toContain(
      "Next: run the clean-up after the database change.",
    );
  });
});

describe("runCopyFiles, back and clean-up", () => {
  it("keeps a file of the old folder that differs, and stops", async () => {
    const { run, state } = setUpCopyFiles({ openFolder: "data-pages" });
    await run({ mode: "copy" });
    state.files.set(`published/data-pages/${PUBLIC_FILE}`, "PUBLIC");

    await expect(run({ mode: "reverse" })).resolves.toBe(1);

    expect(state.files.get(`published/dashboards/${PUBLIC_FILE}`)).toBe(
      "public",
    );
    expect(state.lines).toContain(
      `Not the same in dashboards/: published/${PUBLIC_FILE}`,
    );
  });

  it("copies files published since the change back, and deletes nothing", async () => {
    const { getKeys, run, state } = setUpCopyFiles({
      openFolder: "data-pages",
    });
    await run({ mode: "copy" });
    const numOldFiles = getKeys("/dashboards/").length;
    const newFile = PUBLIC_FILE.replace("r1", "r2");
    state.pages = [{ ...PAGES[0]!, snapshotRevision: "r2", config: CONFIG }];
    state.files.set(`published/data-pages/${newFile}`, "since");

    await expect(run({ mode: "reverse" })).resolves.toBe(0);

    expect(state.files.get(`published/dashboards/${newFile}`)).toBe("since");
    expect(getKeys("/dashboards/")).toHaveLength(numOldFiles + 1);
  });

  it("deletes the old folder only after the change", async () => {
    const { getKeys, run, state } = setUpCopyFiles();
    await run({ mode: "copy" });
    await expect(run({ mode: "cleanUp" })).resolves.toBe(1);
    expect(getKeys("/dashboards/")).toHaveLength(6);

    state.openFolder = "data-pages";
    await expect(run({ mode: "cleanUp", isDryRun: true })).resolves.toBe(0);
    expect(getKeys("/dashboards/")).toHaveLength(6);

    await expect(run({ mode: "cleanUp" })).resolves.toBe(0);
    expect(getKeys("/dashboards/")).toEqual([]);
    expect(getKeys("/data-pages/")).toEqual(COPIED_KEYS);
  });

  it("keeps the old folder when a copy is not there", async () => {
    const { getKeys, run, state } = setUpCopyFiles({
      openFolder: "data-pages",
    });
    await run({ mode: "copy" });
    state.files.delete(`published/data-pages/${PUBLIC_FILE}`);

    await expect(run({ mode: "cleanUp" })).resolves.toBe(1);

    expect(getKeys("/dashboards/")).toHaveLength(6);
  });
});

describe("runCopyFiles, calls that fail", () => {
  it("names a copy that failed, and copies the other files", async () => {
    const { getKeys, run, state } = setUpCopyFiles();
    state.failing.add(`copy published/data-pages/${PUBLIC_FILE}`);

    await expect(run({ mode: "copy" })).resolves.toBe(1);

    expect(state.lines).toContain(
      `Could not copy published/data-pages/${PUBLIC_FILE}: broken`,
    );
    expect(state.lines).toContain(CALL_FAILED);
    expect(getKeys("/data-pages/")).toHaveLength(3);
  });

  it.each([
    ["copy", `copy published/data-pages/${PUBLIC_FILE}`],
    ["compare", `download published/data-pages/${MAP_FILE}`],
  ])("deletes no outdated copy after a failed %s", async (_name, call) => {
    const { run, state } = setUpCopyFiles();
    state.files.set(`published/data-pages/${MAP_FILE}`, "old");
    state.files.set(OUTDATED, "outdated");
    state.failing.add(call);

    await expect(run({ mode: "copy" })).resolves.toBe(1);

    expect(state.files.has(OUTDATED)).toBe(true);
    expect(state.lines).toContain(
      "Outdated copies kept for now: 1. Not every file is copied and " +
        "compared.",
    );
  });

  it("leaves a file alone that it could not compare", async () => {
    const { run, state } = setUpCopyFiles();
    state.files.set(`published/data-pages/${MAP_FILE}`, "old");
    state.failing.add(`download published/data-pages/${MAP_FILE}`);

    await expect(run({ mode: "copy" })).resolves.toBe(1);

    expect(state.files.get(`published/data-pages/${MAP_FILE}`)).toBe("old");
    expect(state.lines[0]).toContain("0 are already the same");
  });

  it("deletes nothing in a clean-up with a failed compare", async () => {
    const { getKeys, run, state } = setUpCopyFiles({
      openFolder: "data-pages",
    });
    await run({ mode: "copy" });
    state.failing.add(`download published/data-pages/${PUBLIC_FILE}`);

    await expect(run({ mode: "cleanUp" })).resolves.toBe(1);

    expect(getKeys("/dashboards/")).toHaveLength(6);
  });

  it("names a file it could not check, and checks the others", async () => {
    const { run, state } = setUpCopyFiles({ openFolder: "data-pages" });
    state.failing.add(`check published/dashboards/${PUBLIC_FILE}`);

    await expect(run({ mode: "copy" })).resolves.toBe(1);

    expect(state.lines).toContain(
      `Could not check published/dashboards/${PUBLIC_FILE}: broken`,
    );
    expect(state.lines).toContain(
      "Public files opened as a visitor: 3. Files for a workspace only, " +
        "compared but not opened: 1.",
    );
    expect(state.lines).toContain(
      "Next: check the connection and VITE_SUPABASE_ANON_KEY in the env " +
        "file, then run this again.",
    );
  });
});

describe("runCopyFiles, what was really deleted", () => {
  it("does not report a copy that storage kept", async () => {
    const { run, state } = setUpCopyFiles();
    state.files.set(OUTDATED, "outdated");
    state.stuck.add(OUTDATED);

    await expect(run({ mode: "copy" })).resolves.toBe(1);

    expect(state.lines.join("\n")).not.toContain("Deleted an outdated");
    expect(state.lines).toContain(`Storage did not delete ${OUTDATED}`);
  });

  it("counts only what a clean-up removed", async () => {
    const { run, state } = setUpCopyFiles({ openFolder: "data-pages" });
    await run({ mode: "copy" });
    state.stuck.add(`published/dashboards/${PUBLIC_FILE}`);

    await expect(run({ mode: "cleanUp" })).resolves.toBe(1);

    expect(state.lines).toContain("Deleted 5 files in dashboards/.");
    expect(state.lines).toContain(
      `Storage did not delete published/dashboards/${PUBLIC_FILE}`,
    );
  });

  it("reports a delete that failed, and deletes in the other bucket", async () => {
    const { getKeys, run, state } = setUpCopyFiles({
      openFolder: "data-pages",
    });
    await run({ mode: "copy" });
    state.failing.add("delete from published");

    await expect(run({ mode: "cleanUp" })).resolves.toBe(1);

    expect(state.lines).toContain("Could not delete from published: broken");
    expect(state.lines).toContain("Deleted 1 files in dashboards/.");
    expect(getKeys("published-private/dashboards/")).toEqual([]);
  });
});
