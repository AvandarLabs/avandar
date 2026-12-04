import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { findAmbiguousEdgeImports } from "./findAmbiguousEdgeImports";

const REPO_ROOT = path.resolve(import.meta.dirname, "../../..");
const createdDirectories: string[] = [];

function _writeFile(filePath: string, contents: string): void {
  mkdirSync(path.dirname(filePath), { recursive: true });
  writeFileSync(filePath, contents);
}

/**
 * A throwaway repo whose one edge function imports `sources`, each written to
 * `shared/<name>.ts`. Removed by the suite's `afterEach`.
 */
function _makeFixtureRepo(
  options: Readonly<{
    imports: Readonly<Record<string, string>> | undefined;
    sources: Readonly<Record<string, string>>;
  }>,
): string {
  const repoRoot = mkdtempSync(path.join(os.tmpdir(), "edge-import-maps-"));
  createdDirectories.push(repoRoot);
  if (options.imports) {
    _writeFile(
      path.join(repoRoot, "functions/fn/deno.json"),
      JSON.stringify({ imports: options.imports }),
    );
  }
  Object.entries(options.sources).forEach(([name, source]) => {
    _writeFile(path.join(repoRoot, `shared/${name}.ts`), source);
  });
  return repoRoot;
}

afterEach(() => {
  createdDirectories.splice(0).forEach((directory) => {
    rmSync(directory, { recursive: true, force: true });
  });
});

describe("findAmbiguousEdgeImports", () => {
  it("finds no ambiguous imports in this repo's edge-reachable code", () => {
    expect(
      findAmbiguousEdgeImports({
        repoRoot: REPO_ROOT,
        functionsDirectory: "supabase/functions",
        sourceDirectories: ["supabase/functions", "shared", "packages/shared"],
      }),
    ).toEqual([]);
  });

  it("reports only imports that extend a local-file key without a trailing slash", () => {
    const repoRoot = _makeFixtureRepo({
      imports: {
        "@pkg": "../../pkg/src/index.ts",
        "@pkg/sql": "../../pkg/src/sql/index.ts",
        "@src/": "../../pkg/src/",
        "npm-lib": "npm:npm-lib@1",
      },
      sources: {
        ambiguous: 'import { quote } from "@pkg/sql";\n',
        multiline: 'import {\n  quote,\n} from "@pkg/sql";\n',
        directoryKey: 'import { quote } from "@src/sql/index.ts";\n',
        exactKey: 'import { quote } from "@pkg";\n',
        npmSubpath: 'import { thing } from "npm-lib/sub";\n',
      },
    });

    expect(
      findAmbiguousEdgeImports({
        repoRoot,
        functionsDirectory: "functions",
        sourceDirectories: ["shared"],
      }).sort(),
    ).toEqual([
      "shared/ambiguous.ts: @pkg/sql",
      "shared/multiline.ts: @pkg/sql",
    ]);
  });

  it("throws when no edge function declares a local-file import map key", () => {
    const repoRoot = _makeFixtureRepo({
      imports: undefined,
      sources: { ambiguous: 'import { quote } from "@pkg/sql";\n' },
    });
    mkdirSync(path.join(repoRoot, "functions/fn"), { recursive: true });

    expect(() => {
      return findAmbiguousEdgeImports({
        repoRoot,
        functionsDirectory: "functions",
        sourceDirectories: ["shared"],
      });
    }).toThrow("No local-file import map keys under functions");
  });
});
