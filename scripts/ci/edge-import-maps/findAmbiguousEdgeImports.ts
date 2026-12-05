import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { isDefined } from "@avandar/utils";

/**
 * The import pattern `supabase functions deploy` uses to walk a function's
 * module graph (`importPathPattern` in the Supabase CLI's
 * `pkg/function/deno.go`). `_getImportSpecifiers` copies it rather than
 * parsing TypeScript, so the scan sees exactly the imports the deploy walk
 * sees and no others.
 */
const CLI_IMPORT_PATH_PATTERN =
  /(?:import|export)\s+(?:type\s+)?(?:\{[^{}]+\}|.*?)\s*(?:from)?\s*["'](.*?)["']|import\(\s*["'](.*?)["']\)/giu;

const SOURCE_FILE_PATTERN = /\.tsx?$/u;

/**
 * Every `.ts` and `.tsx` file under `directory`, skipping `node_modules`.
 * `findAmbiguousEdgeImports` scans each one for import specifiers.
 */
function _listSourceFiles(directory: string): string[] {
  if (!existsSync(directory)) {
    return [];
  }
  return readdirSync(directory, { recursive: true, encoding: "utf8" })
    .filter((relativePath) => {
      return (
        SOURCE_FILE_PATTERN.test(relativePath) &&
        !relativePath.split(path.sep).includes("node_modules")
      );
    })
    .map((relativePath) => {
      return path.join(directory, relativePath);
    });
}

/**
 * The import map keys the deploy walk can wrongly treat as a prefix of a
 * longer specifier: keys without a trailing `/` that point at a local file.
 * `findAmbiguousEdgeImports` flags every specifier that extends one. Keys
 * mapped to `npm:` or URL targets are left out, because the walk skips those
 * targets, so they cannot drop a file from the bundle.
 */
function _getLocalFileImportMapKeys(functionsDirectory: string): Set<string> {
  const keys = readdirSync(functionsDirectory).flatMap((functionName) => {
    const denoJsonPath = path.join(
      functionsDirectory,
      functionName,
      "deno.json",
    );
    if (!existsSync(denoJsonPath)) {
      return [];
    }
    const denoJson = JSON.parse(readFileSync(denoJsonPath, "utf8")) as {
      imports?: Record<string, string>;
    };
    return Object.entries(denoJson.imports ?? {})
      .filter(([key, target]) => {
        return !key.endsWith("/") && /^\.{0,2}\//u.test(target);
      })
      .map(([key]) => {
        return key;
      });
  });
  return new Set(keys);
}

/** The specifiers the deploy walk reads from one source file. */
function _getImportSpecifiers(source: string): string[] {
  return [...source.matchAll(CLI_IMPORT_PATH_PATTERN)]
    .map((match) => {
      return match[1] ?? match[2];
    })
    .filter(isDefined);
}

/**
 * Lists every import in edge-reachable code that `supabase functions deploy`
 * may resolve to a file that does not exist.
 *
 * The deploy bundles each edge function in Docker and mounts only the files
 * it finds by walking the function's imports. That walk rewrites a bare
 * specifier with the first import map key it starts with, in random order,
 * and does not require the key to end in `/`. So when a key such as
 * `@avandar/utils` is a plain prefix of an imported `@avandar/utils/sql`, the
 * walk sometimes resolves it to `.../index.ts/sql`, skips the real file, and
 * the deploy fails with `Module not found`.
 *
 * @param options.repoRoot The repository root.
 * @param options.functionsDirectory The edge functions directory, relative to
 * `repoRoot`. Its `<function>/deno.json` files supply the import map keys.
 * @param options.sourceDirectories The directories to scan, relative to
 * `repoRoot`.
 * @returns One `<relative path>: <specifier>` entry per ambiguous import.
 * @throws When no edge function declares a local-file import map key, so a
 * moved or renamed import map fails the scan instead of passing it.
 */
export function findAmbiguousEdgeImports(
  options: Readonly<{
    repoRoot: string;
    functionsDirectory: string;
    sourceDirectories: readonly string[];
  }>,
): string[] {
  const { repoRoot, functionsDirectory, sourceDirectories } = options;
  const prefixKeys = [
    ..._getLocalFileImportMapKeys(path.join(repoRoot, functionsDirectory)),
  ];
  if (prefixKeys.length === 0) {
    throw new Error(
      `No local-file import map keys under ${functionsDirectory}`,
    );
  }
  return sourceDirectories
    .flatMap((sourceDirectory) => {
      return _listSourceFiles(path.join(repoRoot, sourceDirectory));
    })
    .flatMap((filePath) => {
      return _getImportSpecifiers(readFileSync(filePath, "utf8"))
        .filter((specifier) => {
          return prefixKeys.some((key) => {
            return specifier !== key && specifier.startsWith(key);
          });
        })
        .map((specifier) => {
          return `${path.relative(repoRoot, filePath)}: ${specifier}`;
        });
    });
}
