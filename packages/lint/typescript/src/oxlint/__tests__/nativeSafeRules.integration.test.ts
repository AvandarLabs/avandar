import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import ts from "typescript";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import {
  COERCION_CASES,
  CONCATENATION_SOURCE,
  CRUD_CONTRACT_SOURCE,
  EXTENSIONS,
  FIX_CASES,
  UNSUPPORTED_SOURCES,
} from "./nativeSafeRules.fixtures";
import { runProcess } from "./runProcess";
import { writeRootConfigCopy } from "./writeRootConfigCopy";

type OxlintDiagnostic = { code: string; filename: string; severity: string };

type FixPass = {
  sourcesByName: Map<string, string>;
  errorCodesByName: Map<string, string[]>;
};

const ROOT: string = resolve(import.meta.dirname, "../../../../../..");
const OXLINT_BINARY: string = join(ROOT, "node_modules/.bin/oxlint");
/**
 * Options for type-checking a fixture. The fixtures use only language
 * built-ins, so the checks leave out the DOM library, which would otherwise
 * be most of what each check parses.
 */
const TYPE_CHECK_OPTIONS: ts.CompilerOptions = {
  strict: true,
  noEmit: true,
  skipLibCheck: true,
  types: [],
  lib: ["lib.esnext.d.ts"],
  target: ts.ScriptTarget.ESNext,
  module: ts.ModuleKind.Preserve,
};
const libSourceFiles: Map<string, ts.SourceFile | undefined> = new Map();
const directories: string[] = [];
let fixDirectory: string = "";
let firstPass: FixPass | undefined;
let secondPass: FixPass | undefined;

/**
 * Writes a copy of the root configuration and each case as
 * `fixture.<extension>` in a directory of its own, beside the `target.ts` it
 * may import, under one shared `tsconfig.json`. Returns each fixture's path,
 * relative to `directory`, by case name.
 */
function _writeFixCases(directory: string): Map<string, string> {
  // The root configuration's other JS plugins only report React components,
  // TanStack calls, or repository paths, which no fixture has, so they would
  // only add their import time to each oxlint run.
  writeRootConfigCopy({
    directory,
    jsPluginNames: new Set(["avandar", "eslint-js"]),
    typeAware: true,
  });
  // Every fixture is its own module, so fixtures that declare the same
  // top-level name do not collide in the shared type-aware program.
  writeFileSync(
    join(directory, "tsconfig.json"),
    JSON.stringify({
      compilerOptions: {
        strict: true,
        module: "preserve",
        moduleDetection: "force",
        noEmit: true,
      },
      include: ["**/*.ts", "**/*.js"],
    }),
  );
  return new Map(
    [...FIX_CASES].map(([name, { source, extension = "ts" }], index) => {
      const caseDirectory = join(directory, `case-${index}`);
      mkdirSync(caseDirectory);
      writeFileSync(
        join(caseDirectory, "target.ts"),
        "export interface Shape { name: string }\nexport const value = 1;\n",
      );
      writeFileSync(join(caseDirectory, `fixture.${extension}`), source);
      return [name, `case-${index}/fixture.${extension}`];
    }),
  );
}

/**
 * Fixes the fixtures at `paths`, and only those, under `directory`'s copy of
 * the root configuration without suggestions, and returns the diagnostics
 * oxlint left on them. Fails unless oxlint linted every path, so a skipped
 * fixture cannot pass as unchanged.
 */
async function _runOxlintFix(
  options: Readonly<{ directory: string; paths: readonly string[] }>,
): Promise<OxlintDiagnostic[]> {
  const result = await runProcess({
    command: OXLINT_BINARY,
    args: ["--config", ".oxlintrc.json", "--format", "json", "--fix"].concat(
      options.paths,
    ),
    cwd: options.directory,
  });
  expect(result.error, result.stderr).toBeUndefined();
  expect(result.stderr).toBe("");
  const output: { diagnostics: OxlintDiagnostic[]; number_of_files: number } =
    JSON.parse(result.stdout);
  expect(output.number_of_files).toBe(options.paths.length);
  return output.diagnostics;
}

/**
 * Fixes every case's fixture once, then reads back each fixed source and the
 * error codes oxlint left on it.
 */
async function _runFixPass({
  directory,
  pathsByName,
}: Readonly<{
  directory: string;
  pathsByName: ReadonlyMap<string, string>;
}>): Promise<FixPass> {
  const diagnostics = await _runOxlintFix({
    directory,
    paths: [...pathsByName.values()],
  });
  const namedPaths = [...pathsByName];
  return {
    sourcesByName: new Map(
      namedPaths.map(([name, path]) => {
        return [name, readFileSync(join(directory, path), "utf8")];
      }),
    ),
    errorCodesByName: new Map(
      namedPaths.map(([name, path]) => {
        return [
          name,
          diagnostics
            .filter((diagnostic) => {
              return (
                diagnostic.filename === path && diagnostic.severity === "error"
              );
            })
            .map((diagnostic) => {
              return diagnostic.code;
            }),
        ];
      }),
    ),
  };
}

function _expectErrorCodes(
  options: Readonly<{ errorCodes: readonly string[]; unfixedRule?: string }>,
): void {
  expect(options.errorCodes).toEqual(
    options.unfixedRule ? [options.unfixedRule] : [],
  );
}

/**
 * Reads one case's fixed source, after checking that its fix leaves no error
 * besides the case's `unfixedRule` and that fixing it again changes nothing.
 */
function _getFixedSource(name: string): string {
  const fixCase = FIX_CASES.get(name);
  const fixedSource = firstPass?.sourcesByName.get(name);
  if (!fixCase || !firstPass || fixedSource === undefined || !secondPass) {
    throw new Error(`Add "${name}" to FIX_CASES`);
  }
  const unfixedRule = fixCase.unfixedRule;
  _expectErrorCodes({
    errorCodes: firstPass.errorCodesByName.get(name) ?? [],
    unfixedRule,
  });
  _expectErrorCodes({
    errorCodes: secondPass.errorCodesByName.get(name) ?? [],
    unfixedRule,
  });
  expect(secondPass.sourcesByName.get(name)).toBe(fixedSource);
  return fixedSource;
}

beforeAll(async () => {
  fixDirectory = mkdtempSync(join(tmpdir(), "native-safe-"));
  const pathsByName = _writeFixCases(fixDirectory);
  firstPass = await _runFixPass({ directory: fixDirectory, pathsByName });
  secondPass = await _runFixPass({ directory: fixDirectory, pathsByName });
});

afterAll(() => {
  if (fixDirectory) {
    rmSync(fixDirectory, { recursive: true, force: true });
  }
});

afterEach(() => {
  directories.splice(0).forEach((directory) => {
    rmSync(directory, { recursive: true, force: true });
  });
});

/** Native safe fixes use repository configuration without suggestions. */
describe("native safe fixes", () => {
  it.each(EXTENSIONS)("adds if braces in %s", (extension) => {
    expect(_getFixedSource(`if braces ${extension}`)).toBe(
      "if (enabled) {consume();}\n",
    );
  });
  it.each(EXTENSIONS)(
    "preserves concatenation in avlint-ts-002 fallback in %s",
    (extension) => {
      expect(_getFixedSource(`concatenation ${extension}`)).toBe(
        CONCATENATION_SOURCE,
      );
    },
  );
  it("marks type-only imports", () => {
    expect(_getFixedSource("type-only import")).toContain(
      'import type { Shape } from "./target";',
    );
  });
  it("marks type-only exports using native project types", () => {
    expect(_getFixedSource("type-only export")).toContain(
      "export type { Shape };",
    );
  });
  it("replaces eligible literal assertions", () => {
    expect(_getFixedSource("literal assertion")).toBe(
      'const label = "label" as const;\n',
    );
  });
  it("leaves assertion repair in root fallback", () => {
    expect(_getFixedSource("primitive assertion")).toBe(
      "const count: number = 1;\nconst copy = count as number;\n",
    );
  });
  it("leaves avlint-ts-016 repair in fallback because native extensions has no fixer", () => {
    expect(_getFixedSource("extension import")).toContain(
      'from "./target.ts";',
    );
  });
  it.each(UNSUPPORTED_SOURCES)(
    "preserves unsupported or already valid syntax %s",
    (source) => {
      expect(_getFixedSource(`unsupported ${source}`)).toBe(source);
    },
  );
});

/**
 * A compiler host that parses each TypeScript library file once for all of
 * this file's type checks, since every check reads the same libraries.
 */
function _createLibCachingHost(): ts.CompilerHost {
  const host = ts.createCompilerHost(TYPE_CHECK_OPTIONS);
  const libDirectory = dirname(ts.getDefaultLibFilePath(TYPE_CHECK_OPTIONS));
  return {
    ...host,
    getSourceFile: (fileName, ...options) => {
      if (!fileName.startsWith(libDirectory)) {
        return host.getSourceFile(fileName, ...options);
      }
      if (!libSourceFiles.has(fileName)) {
        libSourceFiles.set(fileName, host.getSourceFile(fileName, ...options));
      }
      return libSourceFiles.get(fileName);
    },
  };
}

/**
 * Type-checks one fixture with TypeScript's own compiler and returns each
 * diagnostic's code.
 */
function _typeErrors(path: string): number[] {
  return ts
    .getPreEmitDiagnostics(
      ts.createProgram({
        rootNames: [path],
        options: TYPE_CHECK_OPTIONS,
        host: _createLibCachingHost(),
      }),
    )
    .map((diagnostic) => {
      return diagnostic.code;
    });
}

async function _nativeAssertionFix(source: string): Promise<{
  before: number[];
  after: number[];
  fixed: string;
}> {
  const directory = mkdtempSync(join(tmpdir(), "native-assertion-"));
  directories.push(directory);
  symlinkSync(join(ROOT, "node_modules"), join(directory, "node_modules"));
  const path = join(directory, "fixture.ts");
  writeFileSync(path, source);
  writeFileSync(
    join(directory, "tsconfig.json"),
    JSON.stringify({
      compilerOptions: { strict: true, noEmit: true, module: "preserve" },
      include: ["fixture.ts"],
    }),
  );
  const config = join(directory, ".oxlintrc.json");
  writeFileSync(
    config,
    JSON.stringify({
      categories: { correctness: "off" },
      options: { typeAware: true },
      rules: { "typescript/no-unnecessary-type-assertion": "error" },
    }),
  );
  const before = _typeErrors(path);
  const run = () => {
    return runProcess({
      command: OXLINT_BINARY,
      args: ["--config", config, "--fix", path],
      cwd: directory,
    });
  };
  const result = await run();
  expect(result.status, result.stdout + result.stderr).toBe(0);
  const fixed = readFileSync(path, "utf8");
  await run();
  expect(readFileSync(path, "utf8")).toBe(fixed);
  return { before, after: _typeErrors(path), fixed };
}

it("proves an isolated native primitive assertion fix compatible with TS5.9", async () => {
  const result = await _nativeAssertionFix(
    "const count: number = 1;\nconst copy = count as number;\n",
  );
  expect(result.fixed).toBe("const count: number = 1;\nconst copy = count;\n");
  expect(result.before).toEqual([]);
  expect(result.after).toEqual([]);
});

it("preserves generic CRUD assertions required by the TS5.9 return contract", () => {
  const directory = mkdtempSync(join(tmpdir(), "crud-contract-"));
  directories.push(directory);
  const path = join(directory, "fixture.ts");
  writeFileSync(path, CRUD_CONTRACT_SOURCE);
  expect(_typeErrors(path)).toEqual([]);
  writeFileSync(path, CRUD_CONTRACT_SOURCE.replace("rows[0] as T", "rows[0]"));
  expect(_typeErrors(path)).toContain(2322);
  expect(_getFixedSource("CRUD contract")).toBe(CRUD_CONTRACT_SOURCE);
});

async function _runJavascript(source: string): Promise<string> {
  const result = await runProcess({
    command: process.execPath,
    args: ["--input-type=module", "-e", source],
  });
  expect(result.status, result.stderr).toBe(0);
  return result.stdout;
}

it.each(COERCION_CASES)(
  "preserves runtime coercion for ambiguous concatenation %s",
  async (source, output) => {
    expect(await _runJavascript(source)).toBe(output);
    const fixed = _getFixedSource(`coercion ${source}`);
    expect(await _runJavascript(fixed)).toBe(output);
    expect(fixed).toBe(source);
  },
);
