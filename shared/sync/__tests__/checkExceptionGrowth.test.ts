import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { CoverageFixtures } from "$/sync/__tests__/CoverageFixtures.ts";
import { checkExceptionGrowth } from "$/sync/checkExceptionGrowth.ts";
import type { CallSite } from "$/sync/checkCoverage.ts";

const SITE: CallSite = {
  file: "src/clients/Rows.ts",
  symbol: "getRows",
  owner: "rows",
  target: "rows",
  method: "select",
  kind: "query",
  transport: "supabase",
};
const LIST_PATH = "shared/sync/exceptions.json";

function _repository(list?: readonly CallSite[]): string {
  const root = CoverageFixtures.create({
    "README.md": "Synthetic growth fixture\n",
    ...(list ? { [LIST_PATH]: JSON.stringify(list) } : {}),
  });
  CoverageFixtures.git({ root, args: ["init", "-q"] });
  CoverageFixtures.commit({ root, message: "test: base" });
  CoverageFixtures.git({ root, args: ["branch", "comparison-base"] });
  return root;
}

function _commitList(options: {
  root: string;
  list: readonly CallSite[];
}): string {
  const { root, list } = options;
  writeFileSync(join(root, LIST_PATH), JSON.stringify(list));
  return CoverageFixtures.commit({ root, message: "test: change exceptions" });
}

function _cli(options: { root: string; base?: string }): {
  status?: number;
  output: string;
} {
  const { root, base = "comparison-base" } = options;
  const result = spawnSync(
    process.execPath,
    [
      join(CoverageFixtures.ROOT, "shared/sync/checkExceptionGrowth.ts"),
      "--base",
      base,
    ],
    { cwd: root, encoding: "utf8" },
  );
  if (result.error) {
    throw result.error;
  }
  return {
    status: result.status ?? undefined,
    output: `${result.stdout}${result.stderr}`,
  };
}

afterEach(CoverageFixtures.removeAll);

describe("exception growth", () => {
  it("rejects another occurrence of an existing semantic operation", () => {
    const moved = {
      ...SITE,
      file: "src/clients/Moved.ts",
      symbol: "renamed",
      owner: "moved",
    };
    expect(() => {
      checkExceptionGrowth([SITE, moved], [SITE]);
    }).toThrow(/growth.*Moved\.ts.*renamed/i);
  });

  it("permits a move, rename and removal without changing semantic identity", () => {
    expect(() => {
      checkExceptionGrowth(
        [{ ...SITE, file: "src/Rows.ts", symbol: "load", owner: "new" }],
        [SITE, SITE],
      );
    }).not.toThrow();
  });

  it("rejects changing an operation's classification", () => {
    expect(() => {
      checkExceptionGrowth([{ ...SITE, kind: "mutation" }], [SITE]);
    }).toThrow(/growth/i);
  });

  it("prints committed identities, totals and every addition before failing", () => {
    const root = _repository([SITE]);
    const base = CoverageFixtures.git({ root, args: ["rev-parse", "HEAD"] });
    const extra = { ...SITE, target: "maps", symbol: "getMaps" };
    const head = _commitList({
      root,
      list: [SITE, extra, { ...extra, target: "datasets" }],
    });
    const result = _cli({ root });
    expect(result.status).toBe(1);
    expect(result.output).toContain(`Base ${base}: 1 exceptions`);
    expect(result.output).toContain(`HEAD ${head}: 3 exceptions`);
    expect(result.output).toMatch(/Added.*getMaps.*maps/);
    expect(result.output).toMatch(/Added.*getMaps.*datasets/);
  });

  it("ignores intermediate growth that HEAD undoes", () => {
    const root = _repository([SITE]);
    _commitList({ root, list: [SITE, { ...SITE, target: "maps" }] });
    _commitList({ root, list: [SITE] });
    expect(_cli({ root }).status).toBe(0);
  });

  it("reads HEAD instead of an edited working list", () => {
    const root = _repository([SITE]);
    writeFileSync(join(root, LIST_PATH), JSON.stringify([SITE, SITE]));
    expect(_cli({ root }).status).toBe(0);
  });

  it("prints a move while permitting removal", () => {
    const root = _repository([SITE, { ...SITE, target: "maps" }]);
    _commitList({
      root,
      list: [
        {
          ...SITE,
          file: "src/clients/Moved.ts",
          symbol: "loadRows",
          owner: "new",
        },
      ],
    });
    const result = _cli({ root });
    expect(result.status).toBe(0);
    expect(result.output).toMatch(
      /Moved.*Rows\.ts.*getRows.*Moved\.ts.*loadRows/,
    );
    expect(result.output).toMatch(/HEAD [a-f0-9]{40}: 1 exceptions/);
  });

  it("uses the merge base when the requested branch has diverged", () => {
    const root = _repository([SITE]);
    const base = CoverageFixtures.git({ root, args: ["rev-parse", "HEAD"] });
    const branch = CoverageFixtures.git({
      root,
      args: ["branch", "--show-current"],
    });
    _commitList({ root, list: [SITE, { ...SITE, target: "maps" }] });
    CoverageFixtures.git({ root, args: ["checkout", "-q", "comparison-base"] });
    _commitList({ root, list: [SITE, { ...SITE, target: "datasets" }] });
    CoverageFixtures.git({ root, args: ["checkout", "-q", branch] });
    const result = _cli({ root });
    expect(result.status).toBe(1);
    expect(result.output).toContain(`Base ${base}: 1 exceptions`);
    expect(result.output).toMatch(/Added.*maps/);
  });

  it("explains how to choose a base that already has an exception list", () => {
    const root = _repository();
    const result = _cli({ root });
    expect(result.status).toBe(1);
    expect(result.output).toMatch(/no exception list.*Choose.*initial/i);
  });

  it("rejects an unknown base with a revision remedy", () => {
    const result = _cli({
      root: _repository([SITE]),
      base: "does-not-exist",
    });
    expect(result.status).toBe(1);
    expect(result.output).toMatch(
      /Unknown base.*does-not-exist.*branch or commit/i,
    );
  });

  it("rejects a shallow clone with a complete-history remedy", () => {
    const root = _repository([SITE]);
    const clone = CoverageFixtures.create({});
    CoverageFixtures.git({
      root,
      args: ["clone", "-q", "--depth=1", `file://${root}`, clone],
    });
    const result = _cli({ root: clone, base: "HEAD" });
    expect(result.status).toBe(1);
    expect(result.output).toMatch(/shallow.*Fetch.*complete/i);
  });

  it("identifies the revision containing a malformed exception record", () => {
    const root = _repository([SITE]);
    writeFileSync(join(root, LIST_PATH), JSON.stringify([{}]));
    const head = CoverageFixtures.commit({
      root,
      message: "test: write an invalid operation",
    });

    const result = _cli({ root });
    expect(result.status).toBe(1);
    expect(result.output).toContain(`Invalid exception list at ${head}`);
  });
});
