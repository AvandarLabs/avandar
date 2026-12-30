import { runCopyFiles } from "@ava-cli/DataPagesCli/CopyFilesCli/runCopyFiles/runCopyFiles";
import { describe, expect, it } from "vitest";
import type {
  FilesFolder,
  PublishedPage,
} from "@ava-cli/DataPagesCli/CopyFilesCli/PublishedPageFiles/PublishedPageFiles";
import type { PublishedFilesStore } from "@ava-cli/DataPagesCli/CopyFilesCli/runCopyFiles/runCopyFiles";

const LEGACY = "00000000-0000-0000-0000-000000000000";
const DATASET = "a1b2c3d4-e5f6-4711-8abc-def012345678";
const MAP = "b1b2c3d4-e5f6-4711-8abc-def012345678";
const PUBLIC_FILE = `public-page/revisions/r1/datasets/${DATASET}.parquet`;
const MAP_FILE = `public-page/revisions/r1/maps/${MAP}.json`;
const LEGACY_FILE = `old-page/datasets/${DATASET}.parquet`;
const TEAM_FILE = `team-page/revisions/r1/datasets/${DATASET}.parquet`;

// Page content as the database stores it: the app writes its keys in snake case
const CONFIG = {
  content: [
    {
      type: "DataViz",
      props: { nl_query: { raw_sql: `SELECT * FROM "${DATASET}"` } },
    },
  ],
};

const PAGES: PublishedPage[] = [
  {
    id: "public-page",
    visibility: "public",
    snapshotRevision: "r1",
    config: {
      content: [...CONFIG.content, { type: "Map", props: { map_id: MAP } }],
    },
  },
  {
    id: "old-page",
    visibility: "public",
    snapshotRevision: LEGACY,
    config: CONFIG,
  },
  {
    id: "team-page",
    visibility: "workspace",
    snapshotRevision: "r1",
    config: CONFIG,
  },
];

/** The public page with one chart that runs `rawSql`. */
function _makePageWithSql(rawSql: string): PublishedPage {
  return {
    ...PAGES[0]!,
    config: {
      content: [{ type: "DataViz", props: { nl_query: { raw_sql: rawSql } } }],
    },
  };
}

type SetUpOptions = {
  pages?: PublishedPage[];
  files?: Record<string, string>;
  openFolder?: FilesFolder;
  busyPageIds?: string[];
  missingBefore?: string[];
};

/** Storage in memory: `published/dashboards/<page>/...` to its content. */
function _setUp(
  options: Readonly<SetUpOptions> = {},
) {
  const files = new Map(
    Object.entries(
      options.files ?? {
        [`published/dashboards/${PUBLIC_FILE}`]: "public",
        [`published/dashboards/${MAP_FILE}`]: "map",
        [`published/dashboards/${LEGACY_FILE}`]: "legacy",
        [`published-private/dashboards/${TEAM_FILE}`]: "team",
        // An earlier publication, and a publish that never finished
        "published/dashboards/public-page/revisions/r0/datasets/x.parquet": "a",
        "published/dashboards/draft/revisions/r9/datasets/x.parquet": "b",
      },
    ),
  );
  const state = {
    openFolder: options.openFolder ?? "dashboards",
    pages: options.pages ?? PAGES,
    missing: options.missingBefore ?? [],
    lines: [] as string[],
    files,
    /** Changes a file while it is copied. */
    corrupt: undefined as string | undefined,
    /** Files a visitor gets an error for. */
    blocked: new Set<string>(),
    /** Files a visitor can open whatever folder the rules look at. */
    exposed: new Set<string>(),
    /** Calls that fail, as `copy published/data-pages/...`. */
    failing: new Set<string>(),
    /** Files that storage does not remove, without saying why. */
    stuck: new Set<string>(),
    /** Happens after the first answer, so in the middle of a run. */
    meanwhile: undefined as (() => void) | undefined,
  };
  function _failWhenAsked(call: string): void {
    if (state.failing.has(call)) {
      throw new Error(`Could not ${call}: broken`);
    }
  }
  async function _answer<Result>(result: Result): Promise<Result> {
    // Calls made at the same moment all see the state before the change
    await Promise.resolve();
    state.meanwhile?.();
    state.meanwhile = undefined;
    return result;
  }
  const store: PublishedFilesStore = {
    readPages: async () => {
      return await _answer({
        openFolder: state.openFolder,
        pages: state.pages,
        busyPageIds: new Set(options.busyPageIds ?? []),
      });
    },
    listFiles: async ({ bucket, folder }) => {
      const start = `${bucket}/${folder}/`;
      const listed = Array.from(files.entries())
        .filter(([key]) => {
          return key.startsWith(start);
        })
        .map(([key, content]) => {
          // Tags differ per file, as they do for large files
          return {
            path: key.slice(start.length),
            size: content.length,
            eTag: key,
          };
        });
      return await _answer(listed);
    },
    copyFile: async ({ bucket, from, to }) => {
      _failWhenAsked(`copy ${bucket}/${to}`);
      if (files.has(`${bucket}/${to}`)) {
        throw new Error("The resource already exists");
      }
      const content = files.get(`${bucket}/${from}`) ?? "";
      files.set(
        `${bucket}/${to}`,
        to === state.corrupt ? content.toUpperCase() : content,
      );
    },
    deleteFiles: async ({ bucket, paths }) => {
      _failWhenAsked(`delete from ${bucket}`);
      const removedPaths = paths.filter((path) => {
        const key = `${bucket}/${path}`;
        return !state.stuck.has(key) && files.delete(key);
      });
      return { removedPaths };
    },
    readHash: async ({ bucket, folder, path }) => {
      _failWhenAsked(`download ${bucket}/${folder}/${path}`);
      return files.get(`${bucket}/${folder}/${path}`) ?? "";
    },
    canVisitorOpen: async ({ bucket, folder, path }) => {
      const key = `${bucket}/${folder}/${path}`;
      _failWhenAsked(`check ${key}`);
      return (
        state.exposed.has(key) ||
        (folder === state.openFolder &&
          files.has(key) &&
          !state.blocked.has(path))
      );
    },
  };
  return {
    state,
    getKeys: (start: string) => {
      return Array.from(files.keys())
        .filter((key) => {
          return key.includes(start);
        })
        .toSorted();
    },
    run: (mode: "copy" | "reverse" | "cleanUp", isDryRun = false) => {
      state.lines = [];
      return runCopyFiles({
        mode,
        isDryRun,
        store,
        missingFilesList: {
          read: async () => {
            return state.missing;
          },
          write: async (lines) => {
            state.missing = [...lines];
          },
        },
        writeLine: (text) => {
          state.lines.push(text);
        },
      });
    },
  };
}

const COPIED_KEYS = [
  `published-private/data-pages/${TEAM_FILE}`,
  `published/data-pages/${LEGACY_FILE}`,
  `published/data-pages/${PUBLIC_FILE}`,
  `published/data-pages/${MAP_FILE}`,
].toSorted();

describe("runCopyFiles", () => {
  it("copies what each page has published now, in every stored form", async () => {
    const { getKeys, run } = _setUp();

    await expect(run("copy")).resolves.toBe(0);

    expect(getKeys("/data-pages/")).toEqual(COPIED_KEYS);
  });

  it("changes nothing in a dry run", async () => {
    const { getKeys, run, state } = _setUp();

    await expect(run("copy", true)).resolves.toBe(0);

    expect(getKeys("/data-pages/")).toEqual([]);
    expect(state.lines).toContain(`Would copy published/${PUBLIC_FILE}`);
  });

  it("copies nothing the second time", async () => {
    const { run, state } = _setUp();
    await run("copy");

    await run("copy");

    expect(state.lines[0]).toContain("4 are already the same");
    expect(state.lines[0]).toContain("0 to copy");
  });

  it("follows what changed between the two runs", async () => {
    const { getKeys, run, state } = _setUp();
    await run("copy");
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

    await expect(run("copy")).resolves.toBe(0);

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
    const { getKeys, run, state } = _setUp({
      openFolder: "data-pages",
      busyPageIds: ["busy"],
    });
    state.files.set(newFile, "new");

    await run("copy");

    expect(getKeys("/busy/")).toEqual([newFile]);
  });

  it("keeps the files of a page that is published during the run", async () => {
    const newFile = `published/data-pages/old-page/revisions/r2/datasets/${DATASET}.parquet`;
    const { getKeys, run, state } = _setUp({ openFolder: "data-pages" });
    state.meanwhile = () => {
      state.files.set(newFile, "new");
      state.pages = PAGES.map((page) => {
        return page.id === "old-page"
          ? { ...page, snapshotRevision: "r2" }
          : page;
      });
    };

    await run("copy");

    expect(getKeys("/old-page/revisions/")).toEqual([newFile]);
  });

  it("accepts a page that was published after the change", async () => {
    const { run, state } = _setUp({ openFolder: "data-pages" });
    state.files.delete(`published/dashboards/${PUBLIC_FILE}`);
    state.files.set(`published/data-pages/${PUBLIC_FILE}`, "newer");

    await expect(run("copy")).resolves.toBe(0);
  });

  it("copies again when a copy has other content", async () => {
    const { run, state } = _setUp();
    state.files.set(`published/data-pages/${PUBLIC_FILE}`, "PUBLIC");

    await expect(run("copy")).resolves.toBe(0);

    expect(state.files.get(`published/data-pages/${PUBLIC_FILE}`)).toBe(
      "public",
    );
  });

  it("stops for a copy that is not the same as its original", async () => {
    const { run, state } = _setUp();
    state.corrupt = `data-pages/${PUBLIC_FILE}`;

    await expect(run("copy")).resolves.toBe(1);

    expect(state.lines).toContain(
      `Copied, but not the same: published/${PUBLIC_FILE}`,
    );
  });

  it("stops when a visitor can open the folder that must be closed", async () => {
    const { run, state } = _setUp({ openFolder: "data-pages" });
    state.exposed.add(`published/dashboards/${PUBLIC_FILE}`);

    await expect(run("copy")).resolves.toBe(1);

    expect(state.lines).toContain(
      `A visitor can open dashboards/${PUBLIC_FILE}`,
    );
  });

  it("stops for a file that a visitor cannot open", async () => {
    const { run, state } = _setUp({ openFolder: "data-pages" });
    state.blocked.add(MAP_FILE);

    await expect(run("copy")).resolves.toBe(1);

    expect(state.lines).toContain(
      `A visitor cannot open data-pages/${MAP_FILE}`,
    );
  });
});

describe("runCopyFiles, files that are gone", () => {
  it("lets a file through that was missing the day before", async () => {
    const { run, state } = _setUp();
    state.files.delete(`published/dashboards/${LEGACY_FILE}`);

    await expect(run("copy")).resolves.toBe(0);
    expect(state.missing).toEqual([`published/${LEGACY_FILE}`]);

    state.openFolder = "data-pages";
    await expect(run("copy")).resolves.toBe(0);
    expect(state.lines).toContain(
      `Missing before the change, so it does not count: published/${LEGACY_FILE}`,
    );
  });

  it("stops for a file that went missing since", async () => {
    const { run, state } = _setUp({
      openFolder: "data-pages",
      missingBefore: [`published/${LEGACY_FILE}`],
    });
    state.files.delete(`published/dashboards/${MAP_FILE}`);

    await expect(run("copy")).resolves.toBe(1);

    expect(state.lines).toContain(`Missing: published/${MAP_FILE}`);
  });

  it("stops when the page was published again since", async () => {
    const { run, state } = _setUp({
      missingBefore: [`published/${LEGACY_FILE}`],
    });
    state.openFolder = "data-pages";
    state.pages = [{ ...PAGES[1]!, snapshotRevision: "r7" }];

    await expect(run("copy")).resolves.toBe(1);
  });
});

describe("runCopyFiles, which files a page needs", () => {
  it("needs no map file for a page published to a workspace", async () => {
    const teamPage: PublishedPage = {
      ...PAGES[2]!,
      config: { content: [{ type: "Map", props: { map_id: MAP } }] },
    };
    const { run } = _setUp({ openFolder: "data-pages", pages: [teamPage] });

    await expect(run("copy")).resolves.toBe(0);
  });

  it("finds the file of a dataset that a query spells in capitals", async () => {
    const page = _makePageWithSql(`SELECT * FROM "${DATASET.toUpperCase()}"`);
    const { run } = _setUp({ openFolder: "data-pages", pages: [page] });

    await expect(run("copy")).resolves.toBe(0);
  });

  it("needs no file for an id that is only a value in a query", async () => {
    // Syntax that only DuckDB reads, so the parser gives up on it
    const page = _makePageWithSql(
      `SELECT * EXCLUDE (a) FROM "${DATASET}" WHERE id = '${MAP}'`,
    );
    const { run } = _setUp({ openFolder: "data-pages", pages: [page] });

    await expect(run("copy")).resolves.toBe(0);
  });

  it("still needs the dataset of a query that only DuckDB reads", async () => {
    const page = _makePageWithSql(`FROM "${MAP}" SELECT *`);
    const { run, state } = _setUp({
      openFolder: "data-pages",
      pages: [page],
    });

    await expect(run("copy")).resolves.toBe(1);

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
    const { run, state } = _setUp({
      openFolder: "data-pages",
      pages: [page],
      files: {},
    });

    await expect(run("copy")).resolves.toBe(1);

    expect(state.lines).toContain(`Missing: published/${LEGACY_FILE}`);
  });

  it("does not read `sql` from a chart that has a newer query", async () => {
    const page = _makeOldPage({
      sql: `SELECT * FROM "${MAP}"`,
      nl_query: { raw_sql: `SELECT * FROM "${DATASET}"` },
    });
    const { run } = _setUp({ openFolder: "data-pages", pages: [page] });

    await expect(run("copy")).resolves.toBe(0);
  });
});

describe("runCopyFiles, what to do about a problem", () => {
  it("says it after a file that is gone", async () => {
    const { run, state } = _setUp({ openFolder: "data-pages" });
    state.files.delete(`published/dashboards/${MAP_FILE}`);

    await run("copy");

    expect(state.lines).toContain(
      "Next: publish that page again, or put the file back at the same " +
        "path under data-pages/. Then run this again.",
    );
  });

  it("says it once for each kind of problem", async () => {
    const { run, state } = _setUp({ openFolder: "data-pages" });
    state.blocked.add(MAP_FILE);
    state.blocked.add(PUBLIC_FILE);

    await run("copy");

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
    const { run, state } = _setUp();

    await run("cleanUp");

    expect(state.lines).toContain(
      "Next: run the clean-up after the database change.",
    );
  });
});

describe("runCopyFiles, back and clean-up", () => {
  it("keeps a file of the old folder that differs, and stops", async () => {
    const { run, state } = _setUp({ openFolder: "data-pages" });
    await run("copy");
    state.files.set(`published/data-pages/${PUBLIC_FILE}`, "PUBLIC");

    await expect(run("reverse")).resolves.toBe(1);

    expect(state.files.get(`published/dashboards/${PUBLIC_FILE}`)).toBe(
      "public",
    );
    expect(state.lines).toContain(
      `Not the same in dashboards/: published/${PUBLIC_FILE}`,
    );
  });

  it("copies files published since the change back, and deletes nothing", async () => {
    const { getKeys, run, state } = _setUp({ openFolder: "data-pages" });
    await run("copy");
    const numOldFiles = getKeys("/dashboards/").length;
    const newFile = PUBLIC_FILE.replace("r1", "r2");
    state.pages = [{ ...PAGES[0]!, snapshotRevision: "r2", config: CONFIG }];
    state.files.set(`published/data-pages/${newFile}`, "since");

    await expect(run("reverse")).resolves.toBe(0);

    expect(state.files.get(`published/dashboards/${newFile}`)).toBe("since");
    expect(getKeys("/dashboards/")).toHaveLength(numOldFiles + 1);
  });

  it("deletes the old folder only after the change", async () => {
    const { getKeys, run, state } = _setUp();
    await run("copy");
    await expect(run("cleanUp")).resolves.toBe(1);
    expect(getKeys("/dashboards/")).toHaveLength(6);

    state.openFolder = "data-pages";
    await expect(run("cleanUp", true)).resolves.toBe(0);
    expect(getKeys("/dashboards/")).toHaveLength(6);

    await expect(run("cleanUp")).resolves.toBe(0);
    expect(getKeys("/dashboards/")).toEqual([]);
    expect(getKeys("/data-pages/")).toEqual(COPIED_KEYS);
  });

  it("keeps the old folder when a copy is not there", async () => {
    const { getKeys, run, state } = _setUp({ openFolder: "data-pages" });
    await run("copy");
    state.files.delete(`published/data-pages/${PUBLIC_FILE}`);

    await expect(run("cleanUp")).resolves.toBe(1);

    expect(getKeys("/dashboards/")).toHaveLength(6);
  });
});

const CALL_FAILED =
  "Next: fix what the line names, then run this again. It continues from " +
  "what is already stored.";
const OUTDATED = "published/data-pages/gone/revisions/r1/datasets/x.parquet";

describe("runCopyFiles, calls that fail", () => {
  it("names a copy that failed, and copies the other files", async () => {
    const { getKeys, run, state } = _setUp();
    state.failing.add(`copy published/data-pages/${PUBLIC_FILE}`);

    await expect(run("copy")).resolves.toBe(1);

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
    const { run, state } = _setUp();
    state.files.set(`published/data-pages/${MAP_FILE}`, "old");
    state.files.set(OUTDATED, "outdated");
    state.failing.add(call);

    await expect(run("copy")).resolves.toBe(1);

    expect(state.files.has(OUTDATED)).toBe(true);
    expect(state.lines).toContain(
      "Outdated copies kept for now: 1. Not every file is copied and " +
        "compared.",
    );
  });

  it("leaves a file alone that it could not compare", async () => {
    const { run, state } = _setUp();
    state.files.set(`published/data-pages/${MAP_FILE}`, "old");
    state.failing.add(`download published/data-pages/${MAP_FILE}`);

    await expect(run("copy")).resolves.toBe(1);

    expect(state.files.get(`published/data-pages/${MAP_FILE}`)).toBe("old");
    expect(state.lines[0]).toContain("0 are already the same");
  });

  it("deletes nothing in a clean-up with a failed compare", async () => {
    const { getKeys, run, state } = _setUp({ openFolder: "data-pages" });
    await run("copy");
    state.failing.add(`download published/data-pages/${PUBLIC_FILE}`);

    await expect(run("cleanUp")).resolves.toBe(1);

    expect(getKeys("/dashboards/")).toHaveLength(6);
  });

  it("names a file it could not check, and checks the others", async () => {
    const { run, state } = _setUp({ openFolder: "data-pages" });
    state.failing.add(`check published/dashboards/${PUBLIC_FILE}`);

    await expect(run("copy")).resolves.toBe(1);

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
    const { run, state } = _setUp();
    state.files.set(OUTDATED, "outdated");
    state.stuck.add(OUTDATED);

    await expect(run("copy")).resolves.toBe(1);

    expect(state.lines.join("\n")).not.toContain("Deleted an outdated");
    expect(state.lines).toContain(`Storage did not delete ${OUTDATED}`);
  });

  it("counts only what a clean-up removed", async () => {
    const { run, state } = _setUp({ openFolder: "data-pages" });
    await run("copy");
    state.stuck.add(`published/dashboards/${PUBLIC_FILE}`);

    await expect(run("cleanUp")).resolves.toBe(1);

    expect(state.lines).toContain("Deleted 5 files in dashboards/.");
    expect(state.lines).toContain(
      `Storage did not delete published/dashboards/${PUBLIC_FILE}`,
    );
  });

  it("reports a delete that failed, and deletes in the other bucket", async () => {
    const { getKeys, run, state } = _setUp({ openFolder: "data-pages" });
    await run("copy");
    state.failing.add("delete from published");

    await expect(run("cleanUp")).resolves.toBe(1);

    expect(state.lines).toContain("Could not delete from published: broken");
    expect(state.lines).toContain("Deleted 1 files in dashboards/.");
    expect(getKeys("published-private/dashboards/")).toEqual([]);
  });
});
