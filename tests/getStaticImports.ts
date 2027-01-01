import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import ts from "typescript";

const ROOT = resolve(import.meta.dirname, "..");
const ASSET_IMPORT = /\.(css|svg|png|json|sql)$/;

function _getCompilerOptions(): ts.CompilerOptions {
  const config = ts.getParsedCommandLineOfConfigFile(
    resolve(ROOT, "tsconfig.app.json"),
    {
      module: ts.ModuleKind.ESNext,
      composite: false,
      incremental: false,
      declaration: false,
      declarationMap: false,
    },
    {
      ...ts.sys,
      onUnRecoverableConfigFileDiagnostic: ({ messageText }) => {
        throw new Error(ts.flattenDiagnosticMessageText(messageText, "\n"));
      },
    },
  );
  if (config === undefined) {
    throw new Error("Could not read the app TypeScript configuration.");
  }
  return config.options;
}

const COMPILER_OPTIONS = _getCompilerOptions();

function _getStaticImportNames(file: string): string[] {
  // Use emitted JavaScript so type-only imports and re-exports are erased.
  const { outputText } = ts.transpileModule(readFileSync(file, "utf8"), {
    fileName: file,
    compilerOptions: COMPILER_OPTIONS,
  });
  const source = ts.createSourceFile(
    "module.js",
    outputText,
    ts.ScriptTarget.Latest,
  );
  return source.statements.flatMap((statement) => {
    if (
      !ts.isImportDeclaration(statement) &&
      !ts.isExportDeclaration(statement)
    ) {
      return [];
    }
    const { moduleSpecifier } = statement;
    return moduleSpecifier && ts.isStringLiteral(moduleSpecifier)
      ? [moduleSpecifier.text]
      : [];
  });
}

/**
 * Traces static runtime imports from a repo-relative entry point for tests that
 * guard initial loading, such as keeping editor code out of a read-only view.
 * Each file or package maps to its first importer. The entry has no importer.
 */
export function getStaticImports(entry: string): {
  files: ReadonlyMap<string, string | undefined>;
  packages: ReadonlyMap<string, string>;
} {
  const files = new Map<string, string | undefined>([
    [resolve(ROOT, entry), undefined],
  ]);
  const packages = new Map<string, string>();

  // Map.forEach visits files added during traversal. Each file is visited once.
  files.forEach((_, file) => {
    _getStaticImportNames(file).forEach((name) => {
      if (name.includes("?") || ASSET_IMPORT.test(name)) {
        return;
      }
      const { resolvedModule } = ts.resolveModuleName(
        name,
        file,
        COMPILER_OPTIONS,
        ts.sys,
      );
      const isOwnFile =
        resolvedModule !== undefined &&
        !resolvedModule.isExternalLibraryImport &&
        !resolvedModule.resolvedFileName.includes("/node_modules/");
      if (isOwnFile) {
        if (!files.has(resolvedModule.resolvedFileName)) {
          files.set(resolvedModule.resolvedFileName, file);
        }
      } else if (!packages.has(name)) {
        packages.set(name, file);
      }
    });
  });

  return { files, packages };
}
