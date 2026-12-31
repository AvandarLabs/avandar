import { readFileSync } from "node:fs";
import { relative } from "node:path";
import ts from "typescript";
import { AccessTables } from "$/sync/accessTables.ts";
import { CoverageScan } from "$/sync/CoverageScan.ts";
import { CoverageSource } from "$/sync/CoverageSource.ts";
import type { CallSite, CoverageContext } from "$/sync/CoverageSource.ts";

export type { CallSite } from "$/sync/CoverageSource.ts";

const { key: _key } = CoverageSource;

function _inventoryFiles(root: string): string[] {
  return [
    ...CoverageScan.files({ root, directory: "src" }),
    ...CoverageScan.files({ root, directory: "shared" }),
    ...CoverageScan.files({ root, directory: "packages/shared/sync/src" }),
    ...CoverageScan.files({ root, directory: "supabase/functions" }).filter(
      (file) => {
        return /Routes(?:\/[^/]+)?\.(?:types\.)?ts$/.test(file);
      },
    ),
  ].sort();
}

function _inventorySources(
  files: readonly string[],
): Map<string, ts.SourceFile> {
  return new Map(
    files.map((file) => {
      return [
        file,
        ts.createSourceFile(
          file,
          readFileSync(file, "utf8"),
          ts.ScriptTarget.Latest,
          true,
        ),
      ];
    }),
  );
}

function _inventoryProgram(options: {
  root: string;
  files: readonly string[];
  sources: Map<string, ts.SourceFile>;
}): ts.TypeChecker {
  const { root, files, sources } = options;
  const compilerOptions: ts.CompilerOptions = {
    noResolve: true,
    target: ts.ScriptTarget.Latest,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    baseUrl: root,
    paths: {
      "$/*": ["shared/*"],
      "@/*": ["src/*"],
      "@sbfn/*": ["supabase/functions/*"],
      "@sync/*": ["packages/shared/sync/*"],
    },
  };
  const host = ts.createCompilerHost(compilerOptions);
  const getSourceFile = host.getSourceFile;
  host.getSourceFile = (file, languageVersion) => {
    return (
      sources.get(file) ??
      (/typescript\/lib\/lib[^/]*\.d\.ts$/.test(file)
        ? getSourceFile(file, languageVersion)
        : undefined)
    );
  };
  return ts.createProgram([...files], compilerOptions, host).getTypeChecker();
}

function _scanSources(options: {
  root: string;
  sources: Map<string, ts.SourceFile>;
  checker: ts.TypeChecker;
}): CallSite[] {
  const { root, sources, checker } = options;
  const routes: CallSite[] = [];
  const calls: CallSite[] = [];
  const fallbacks = new Map<ts.CallExpression, CallSite[]>();
  const state = { root, sources, checker, routes, calls, fallbacks };
  sources.forEach((source) => {
    const context: CoverageContext = { ...state, source };
    CoverageScan.routes({ context, node: source });
  });
  sources.forEach((source) => {
    if (relative(root, source.fileName).startsWith("supabase/")) {
      return;
    }
    CoverageScan.visit({
      context: { ...state, source },
      node: source,
    });
  });
  const deferred = [...fallbacks.values()].flat();
  const unique = new Map(
    [...routes, ...calls, ...deferred].map((site) => {
      return [`${_key(site)}:${site.line}:${site.column}`, site];
    }),
  );
  return [...unique.values()].sort((a, b) => {
    return (
      a.file.localeCompare(b.file) ||
      (a.line ?? 0) - (b.line ?? 0) ||
      a.target.localeCompare(b.target)
    );
  });
}

/**
 * Finds application data operations without importing or executing app modules.
 * Server definitions supply typed route targets, including dynamic path parts.
 */
export function inventory(root: string): CallSite[] {
  const files = _inventoryFiles(root);
  const sources = _inventorySources(files);
  return _scanSources({
    root,
    sources,
    checker: _inventoryProgram({ root, files, sources }),
  });
}

/**
 * Requires an exact multiset of unmanaged sites with current location evidence.
 * Neither an unlisted operation nor a stale exception can silently pass.
 */
export function checkCoverage(
  current: readonly CallSite[],
  baseline: readonly CallSite[],
): void {
  const remaining = new Map<string, number>();
  baseline.forEach((site) => {
    const key = _key(site);
    remaining.set(key, (remaining.get(key) ?? 0) + 1);
  });
  current
    .filter((site) => {
      return site.kind !== "registered";
    })
    .forEach((site) => {
      if (
        site.kind === "mutation" &&
        AccessTables.get(site.target) &&
        (!site.command || site.command !== AccessTables.commandFor(site))
      ) {
        throw new Error(
          `Commandless access-table mutation at ${site.file}:${site.line ?? 1} ${site.symbol} ${site.method} ${site.target}. Use the table's named command; generic row writes are not allowed.`,
        );
      }
      const key = _key(site);
      const count = remaining.get(key) ?? 0;
      if (count === 0) {
        throw new Error(
          `unclassified ${site.kind} at ${site.file}:${site.line ?? 1} ${site.symbol} ${site.method} ${site.target}. Register the operation with the sync layer; the exception baseline may only shrink.`,
        );
      }
      remaining.set(key, count - 1);
    });
  const stale = baseline.find((site) => {
    return (remaining.get(_key(site)) ?? 0) > 0;
  });
  if (stale) {
    throw new Error(
      `Stale exception at ${stale.file} ${stale.symbol} ${stale.method} ${stale.target}. Remove the entry whose operation is no longer present.`,
    );
  }
}
