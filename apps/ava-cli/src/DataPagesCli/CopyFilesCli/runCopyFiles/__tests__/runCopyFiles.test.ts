import {
  COPIED_KEYS,
  DATASET,
  LEGACY_FILE,
  makePageWithSql,
  MAP,
  MAP_FILE,
  PAGES,
  PUBLIC_FILE,
  setUpCopyFiles,
  TEAM_FILE,
} from "@ava-cli/DataPagesCli/CopyFilesCli/runCopyFiles/__tests__/runCopyFiles.testFixtures";
import { describe, expect, it } from "vitest";
import type { PublishedPage } from "@ava-cli/DataPagesCli/CopyFilesCli/PublishedPageFiles";

describe("runCopyFiles", () => {
  it("copies what each page has published now, in every stored form", async () => {
    const { getKeys, run, state } = setUpCopyFiles();

    await expect(run({ mode: "copy" })).resolves.toBe(0);

    expect(getKeys("/data-pages/")).toEqual(COPIED_KEYS);
    // Two folders in two buckets, then the folder with the new copies again
    expect(state.numListCalls).toBe(6);
  });

  it("changes nothing in a dry run", async () => {
    const { getKeys, run, state } = setUpCopyFiles();

    await expect(run({ mode: "copy", isDryRun: true })).resolves.toBe(0);

    expect(getKeys("/data-pages/")).toEqual([]);
    expect(state.lines).toContain(`Would copy published/${PUBLIC_FILE}`);
  });

  it("copies nothing the second time", async () => {
    const { run, state } = setUpCopyFiles();
    await run({ mode: "copy" });

    await expect(run({ mode: "copy" })).resolves.toBe(0);

    expect(state.lines[0]).toContain("4 are already the same");
    expect(state.lines[0]).toContain("0 to copy");
    // There is no copy to check, so no folder is listed a second time
    expect(state.numListCalls).toBe(4);
  });

  it("follows what changed between the two runs", async () => {
    const { getKeys, run, state } = setUpCopyFiles();
    await run({ mode: "copy" });
    // Published again, and one page is not published any more
    state.pages = [{ ...PAGES[0]!, snapshotRevision: "r2" }, PAGES[2]!];
    state.files.set(
      `published/dashboards/${PUBLIC_FILE.replace("r1", "r2")}`,
      "new",
    );
    state.files.set(
      `published/dashboards/${MAP_FILE.replace("r1", "r2")}`,
      "new map",
    );
    state.openFolder = "data-pages";

    await expect(run({ mode: "copy" })).resolves.toBe(0);

    expect(getKeys("/data-pages/")).toEqual(
      [
        `published-private/data-pages/${TEAM_FILE}`,
        `published/data-pages/${PUBLIC_FILE.replace("r1", "r2")}`,
        `published/data-pages/${MAP_FILE.replace("r1", "r2")}`,
      ].toSorted(),
    );
  });

  it("keeps the new files of a page that is being published", async () => {
    const newFile = "published/data-pages/busy/revisions/r5/datasets/x.parquet";
    const { getKeys, run, state } = setUpCopyFiles({
      openFolder: "data-pages",
      busyPageIds: ["busy"],
    });
    state.files.set(newFile, "new");

    await run({ mode: "copy" });

    expect(getKeys("/busy/")).toEqual([newFile]);
  });

  it("keeps the files of a page that is published during the run", async () => {
    const newFile = `published/data-pages/old-page/revisions/r2/datasets/${DATASET}.parquet`;
    const { getKeys, run, state } = setUpCopyFiles({
      openFolder: "data-pages",
    });
    state.meanwhile = () => {
      state.files.set(newFile, "new");
      state.pages = PAGES.map((page) => {
        return page.id === "old-page"
          ? { ...page, snapshotRevision: "r2" }
          : page;
      });
    };

    await run({ mode: "copy" });

    expect(getKeys("/old-page/revisions/")).toEqual([newFile]);
  });

  it("accepts a page that was published after the change", async () => {
    const { run, state } = setUpCopyFiles({ openFolder: "data-pages" });
    state.files.delete(`published/dashboards/${PUBLIC_FILE}`);
    state.files.set(`published/data-pages/${PUBLIC_FILE}`, "newer");

    await expect(run({ mode: "copy" })).resolves.toBe(0);
  });

  it("copies again when a copy has other content", async () => {
    const { run, state } = setUpCopyFiles();
    state.files.set(`published/data-pages/${PUBLIC_FILE}`, "PUBLIC");

    await expect(run({ mode: "copy" })).resolves.toBe(0);

    expect(state.files.get(`published/data-pages/${PUBLIC_FILE}`)).toBe(
      "public",
    );
  });

  it("stops for a copy that is not the same as its original", async () => {
    const { run, state } = setUpCopyFiles();
    state.corrupt = `data-pages/${PUBLIC_FILE}`;

    await expect(run({ mode: "copy" })).resolves.toBe(1);

    expect(state.lines).toContain(
      `Copied, but not the same: published/${PUBLIC_FILE}`,
    );
  });

  it("stops when a visitor can open the folder that must be closed", async () => {
    const { run, state } = setUpCopyFiles({ openFolder: "data-pages" });
    state.exposed.add(`published/dashboards/${PUBLIC_FILE}`);

    await expect(run({ mode: "copy" })).resolves.toBe(1);

    expect(state.lines).toContain(
      `A visitor can open dashboards/${PUBLIC_FILE}`,
    );
  });

  it("stops for a file that a visitor cannot open", async () => {
    const { run, state } = setUpCopyFiles({ openFolder: "data-pages" });
    state.blocked.add(MAP_FILE);

    await expect(run({ mode: "copy" })).resolves.toBe(1);

    expect(state.lines).toContain(
      `A visitor cannot open data-pages/${MAP_FILE}`,
    );
  });
});

describe("runCopyFiles, files that are gone", () => {
  it("lets a file through that was missing the day before", async () => {
    const { run, state } = setUpCopyFiles();
    state.files.delete(`published/dashboards/${LEGACY_FILE}`);

    await expect(run({ mode: "copy" })).resolves.toBe(0);
    expect(state.missing).toEqual([`published/${LEGACY_FILE}`]);

    state.openFolder = "data-pages";
    await expect(run({ mode: "copy" })).resolves.toBe(0);
    expect(state.lines).toContain(
      `Missing before the change, so it does not count: published/${LEGACY_FILE}`,
    );
  });

  it("stops for a file that went missing since", async () => {
    const { run, state } = setUpCopyFiles({
      openFolder: "data-pages",
      missingBefore: [`published/${LEGACY_FILE}`],
    });
    state.files.delete(`published/dashboards/${MAP_FILE}`);

    await expect(run({ mode: "copy" })).resolves.toBe(1);

    expect(state.lines).toContain(`Missing: published/${MAP_FILE}`);
  });

  it("stops when the page was published again since", async () => {
    const { run, state } = setUpCopyFiles({
      missingBefore: [`published/${LEGACY_FILE}`],
    });
    state.openFolder = "data-pages";
    state.pages = [{ ...PAGES[1]!, snapshotRevision: "r7" }];

    await expect(run({ mode: "copy" })).resolves.toBe(1);
  });
});

describe("runCopyFiles, which files a page needs", () => {
  /** A public page whose only block shows the map with this stored id. */
  function _makeMapPage(mapId: string): PublishedPage {
    return {
      ...PAGES[0]!,
      config: { content: [{ type: "Map", props: { map_id: mapId } }] },
    };
  }

  it("needs no map file for a page published to a workspace", async () => {
    const teamPage: PublishedPage = {
      ...PAGES[2]!,
      config: { content: [{ type: "Map", props: { map_id: MAP } }] },
    };
    const { run } = setUpCopyFiles({
      openFolder: "data-pages",
      pages: [teamPage],
    });

    await expect(run({ mode: "copy" })).resolves.toBe(0);
  });

  it.each([
    { mapId: "", storedPaths: [] },
    { mapId: "coverage-map", storedPaths: [] },
    { mapId: MAP.toUpperCase(), storedPaths: [MAP_FILE] },
    { mapId: MAP, storedPaths: [MAP_FILE] },
  ])(
    "misses no file for a map block with id `$mapId`",
    async ({ mapId, storedPaths }) => {
      const { run, state } = setUpCopyFiles({
        openFolder: "data-pages",
        pages: [_makeMapPage(mapId)],
        files: Object.fromEntries(
          storedPaths.map((path) => {
            return [`published/data-pages/${path}`, "map"];
          }),
        ),
      });

      await expect(run({ mode: "copy" })).resolves.toBe(0);

      expect(state.lines.join("\n")).not.toContain("Missing");
    },
  );

  it("stops for a map file that is in neither folder", async () => {
    const { run, state } = setUpCopyFiles({
      openFolder: "data-pages",
      pages: [_makeMapPage(MAP)],
      files: {},
    });

    await expect(run({ mode: "copy" })).resolves.toBe(1);

    expect(state.lines).toContain(`Missing: published/${MAP_FILE}`);
  });

  it("finds the file of a dataset that a query spells in capitals", async () => {
    const page = makePageWithSql(`SELECT * FROM "${DATASET.toUpperCase()}"`);
    const { run } = setUpCopyFiles({
      openFolder: "data-pages",
      pages: [page],
    });

    await expect(run({ mode: "copy" })).resolves.toBe(0);
  });

  it("needs no file for an id that is only a value in a query", async () => {
    // Syntax that only DuckDB reads, so the parser gives up on it
    const page = makePageWithSql(
      `SELECT * EXCLUDE (a) FROM "${DATASET}" WHERE id = '${MAP}'`,
    );
    const { run } = setUpCopyFiles({
      openFolder: "data-pages",
      pages: [page],
    });

    await expect(run({ mode: "copy" })).resolves.toBe(0);
  });

  it("still needs the dataset of a query that only DuckDB reads", async () => {
    const page = makePageWithSql(`FROM "${MAP}" SELECT *`);
    const { run, state } = setUpCopyFiles({
      openFolder: "data-pages",
      pages: [page],
    });

    await expect(run({ mode: "copy" })).resolves.toBe(1);

    expect(state.lines).toContain(
      `Missing: published/public-page/revisions/r1/datasets/${MAP}.parquet`,
    );
  });
});

describe("runCopyFiles, charts in the first content format", () => {
  /** An oldest-form page whose only chart has these stored props. */
  function _makeOldPage(props: Record<string, unknown>): PublishedPage {
    return {
      ...PAGES[1]!,
      config: {
        root: { props: {} },
        content: [{ type: "DataViz", props: { id: "DataViz-1", ...props } }],
      },
    };
  }

  it("needs the dataset of a chart that holds its query as `sql`", async () => {
    const page = _makeOldPage({
      prompt: "count the rows",
      sql: `SELECT * FROM "${DATASET}"`,
      sql_generated_from_prompt: `SELECT * FROM "${DATASET}"`,
      sql_error: "",
      generate_sql_request_id: "",
    });
    const { run, state } = setUpCopyFiles({
      openFolder: "data-pages",
      pages: [page],
      files: {},
    });

    await expect(run({ mode: "copy" })).resolves.toBe(1);

    expect(state.lines).toContain(`Missing: published/${LEGACY_FILE}`);
  });

  it("does not read `sql` from a chart that has a newer query", async () => {
    const page = _makeOldPage({
      sql: `SELECT * FROM "${MAP}"`,
      nl_query: { raw_sql: `SELECT * FROM "${DATASET}"` },
    });
    const { run } = setUpCopyFiles({
      openFolder: "data-pages",
      pages: [page],
    });

    await expect(run({ mode: "copy" })).resolves.toBe(0);
  });
});
