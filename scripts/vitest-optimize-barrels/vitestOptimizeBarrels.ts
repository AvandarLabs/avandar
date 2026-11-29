import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import type { Plugin } from "vite";

/** One target entry inside a barrel module's re-export map. */
export type BarrelExportTarget = {
  exportKind: "default" | "named";
  originalName: string;
  targetPath: string;
};

/** Lookup from exported symbol name to its direct target module. */
export type BarrelExportMap = ReadonlyMap<string, BarrelExportTarget>;

const RE_EXPORT_PATTERN = /export\s*\{([^}]+)\}\s*from\s*["']([^"']+)["']/g;
const ALIAS_SPECIFIER_PATTERN = /^(\w+)\s+as\s+(\w+)$/;

function _buildTargetPath(options: {
  specifier: string;
  barrelDir: string;
  aliasPrefixes: Readonly<Record<string, string>>;
}): string {
  const { specifier, barrelDir, aliasPrefixes } = options;
  const matchedAlias = Object.entries(aliasPrefixes).find(([prefix]) => {
    return specifier.startsWith(prefix);
  });
  if (matchedAlias) {
    const [prefix, targetDir] = matchedAlias;
    return path.join(targetDir, specifier.slice(prefix.length));
  }
  if (specifier.startsWith(".")) {
    return path.resolve(barrelDir, specifier);
  }
  return specifier;
}

function _parseReExportSpecifier(
  rawSpecifier: string,
  targetPath: string,
): [string, BarrelExportTarget] | undefined {
  const trimmed = rawSpecifier.trim();
  if (trimmed === "" || trimmed.startsWith("type ")) {
    return undefined;
  }
  const aliasMatch = ALIAS_SPECIFIER_PATTERN.exec(trimmed);
  if (aliasMatch) {
    const originalName = aliasMatch[1]!;
    const exportedName = aliasMatch[2]!;
    return [
      exportedName,
      {
        exportKind: originalName === "default" ? "default" : "named",
        originalName,
        targetPath,
      },
    ];
  }
  return [trimmed, { exportKind: "named", originalName: trimmed, targetPath }];
}

/**
 * Parses static `export { ... } from "..."` statements from a barrel file into
 * a map from exported symbol name to its direct file target.
 *
 * Used by `createVitestOptimizeBarrelsPlugin` to index workspace and library
 * barrels at test startup.
 */
export function parseBarrelReExports(
  options: Readonly<{
    barrelSource: string;
    barrelDir: string;
    aliasPrefixes?: Readonly<Record<string, string>>;
  }>,
): Map<string, BarrelExportTarget> {
  const { barrelSource, barrelDir, aliasPrefixes = {} } = options;
  const exportMap = new Map<string, BarrelExportTarget>();

  Array.from(barrelSource.matchAll(RE_EXPORT_PATTERN)).forEach((match) => {
    const specifierList = match[1] ?? "";
    const rawFromPath = match[2] ?? "";
    const targetPath = _buildTargetPath({
      specifier: rawFromPath,
      barrelDir,
      aliasPrefixes,
    });
    specifierList.split(",").forEach((rawSpecifier) => {
      const entry = _parseReExportSpecifier(rawSpecifier, targetPath);
      if (entry) {
        exportMap.set(entry[0], entry[1]);
      }
    });
  });

  return exportMap;
}

function _escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function _isMockedPackageInFile(code: string, packageName: string): boolean {
  return (
    code.includes(`vi.mock("${packageName}"`) ||
    code.includes(`vi.mock('${packageName}'`) ||
    code.includes(`vi.doMock("${packageName}"`) ||
    code.includes(`vi.doMock('${packageName}'`)
  );
}

function _partitionImportSpecifiers(options: {
  specifierList: string;
  exportMap: BarrelExportMap;
}): {
  defaultImports: string[];
  namedByTarget: Map<string, string[]>;
  keptSpecifiers: string[];
} {
  const { specifierList, exportMap } = options;
  const defaultImports: string[] = [];
  const namedByTarget = new Map<string, string[]>();
  const keptSpecifiers: string[] = [];

  specifierList
    .split(",")
    .map((part) => {
      return part.trim();
    })
    .filter((part) => {
      return part !== "";
    })
    .forEach((specifier) => {
      if (specifier.startsWith("type ")) {
        keptSpecifiers.push(specifier);
        return;
      }
      const aliasMatch = ALIAS_SPECIFIER_PATTERN.exec(specifier);
      const importedName = aliasMatch ? aliasMatch[1]! : specifier;
      const localName = aliasMatch ? aliasMatch[2]! : specifier;
      const target = exportMap.get(importedName);
      if (!target) {
        keptSpecifiers.push(specifier);
        return;
      }
      if (target.exportKind === "default") {
        defaultImports.push(
          `import ${localName} from ${JSON.stringify(target.targetPath)};`,
        );
        return;
      }
      const binding =
        target.originalName === localName
          ? localName
          : `${target.originalName} as ${localName}`;
      const existing = namedByTarget.get(target.targetPath) ?? [];
      namedByTarget.set(target.targetPath, [...existing, binding]);
    });

  return { defaultImports, namedByTarget, keptSpecifiers };
}

function _buildRewrittenStatements(options: {
  specifierList: string;
  packageName: string;
  exportMap: BarrelExportMap;
}): string | undefined {
  const { specifierList, packageName, exportMap } = options;
  if (specifierList.includes("//") || specifierList.includes("/*")) {
    return undefined;
  }

  const { defaultImports, namedByTarget, keptSpecifiers } =
    _partitionImportSpecifiers({ specifierList, exportMap });

  if (defaultImports.length === 0 && namedByTarget.size === 0) {
    return undefined;
  }

  const namedStatements = Array.from(namedByTarget.entries()).map(
    ([targetPath, bindings]) => {
      return `import { ${bindings.join(", ")} } from ${JSON.stringify(targetPath)};`;
    },
  );
  const fallbackStatements =
    keptSpecifiers.length > 0
      ? [
          `import { ${keptSpecifiers.join(", ")} } from ${JSON.stringify(packageName)};`,
        ]
      : [];

  return [...namedStatements, ...defaultImports, ...fallbackStatements].join(
    "\n",
  );
}

/**
 * Rewrites static named imports from configured barrel packages to direct file
 * imports. Returns `undefined` when no import statement changed.
 *
 * Called by `createVitestOptimizeBarrelsPlugin`'s transform hook on non-vendor
 * source files during Vitest runs.
 */
export function rewriteBarrelImports(
  options: Readonly<{
    code: string;
    barrelRules: ReadonlyMap<string, BarrelExportMap>;
  }>,
): string | undefined {
  const { code, barrelRules } = options;
  const matchedPackages = Array.from(barrelRules.keys()).filter(
    (packageName) => {
      return (
        code.includes(packageName) && !_isMockedPackageInFile(code, packageName)
      );
    },
  );
  if (matchedPackages.length === 0) {
    return undefined;
  }

  const packageUnion = matchedPackages.map(_escapeRegExp).join("|");
  const importPattern = new RegExp(
    `(^|\\n)([ \\t]*)import\\s*\\{([^}]+)\\}\\s*from\\s*["'](${packageUnion})["']\\s*;?`,
    "g",
  );

  let hasChanged = false;
  const rewritten = code.replace(
    importPattern,
    (
      fullMatch,
      linePrefix: string,
      indent: string,
      specifierList: string,
      packageName: string,
    ) => {
      const exportMap = barrelRules.get(packageName);
      if (!exportMap) {
        return fullMatch;
      }
      const replacement = _buildRewrittenStatements({
        specifierList,
        packageName,
        exportMap,
      });
      if (!replacement) {
        return fullMatch;
      }
      hasChanged = true;
      const indented = replacement
        .split("\n")
        .map((line) => {
          return `${indent}${line}`;
        })
        .join("\n");
      return `${linePrefix}${indented}`;
    },
  );

  return hasChanged ? rewritten : undefined;
}

function _loadOptionalBarrel(options: {
  barrelFilePath: string;
  aliasPrefixes?: Readonly<Record<string, string>>;
  allowedExports?: ReadonlySet<string>;
}): BarrelExportMap | undefined {
  const { barrelFilePath, aliasPrefixes, allowedExports } = options;
  if (!existsSync(barrelFilePath)) {
    return undefined;
  }
  const parsed = parseBarrelReExports({
    barrelSource: readFileSync(barrelFilePath, "utf-8"),
    barrelDir: path.dirname(barrelFilePath),
    aliasPrefixes,
  });
  if (!allowedExports) {
    return parsed;
  }
  return new Map(
    Array.from(parsed.entries()).filter(([exportName]) => {
      return allowedExports.has(exportName);
    }),
  );
}

function _buildDefaultBarrelRules(
  repoRootDir: string,
): Map<string, BarrelExportMap> {
  const barrelRules = new Map<string, BarrelExportMap>();
  const utilsSrcDir = path.join(repoRootDir, "packages/shared/utils/src");
  const utilsMap = _loadOptionalBarrel({
    barrelFilePath: path.join(utilsSrcDir, "index.ts"),
    aliasPrefixes: { "@utils/": `${utilsSrcDir}/` },
  });
  if (utilsMap) {
    barrelRules.set("@avandar/utils", utilsMap);
  }

  // Only bypass `AvaUiProvider` on `@avandar/ui` so `AvandarAppProvider` does
  // not pull all 75 UI components into every test while leaving UI component
  // mocks (`Link`, `Callout`, `NavLinkList`, `DangerousActionButton`) intact.
  const uiSrcDir = path.join(repoRootDir, "packages/web/ui/src");
  const uiProviderMap = _loadOptionalBarrel({
    barrelFilePath: path.join(uiSrcDir, "index.ts"),
    aliasPrefixes: { "@ui/": `${uiSrcDir}/` },
    allowedExports: new Set(["AvaUiProvider"]),
  });
  if (uiProviderMap) {
    barrelRules.set("@avandar/ui", uiProviderMap);
  }

  const tablerEntryPath = path.join(
    repoRootDir,
    "node_modules/@tabler/icons-react/dist/esm/tabler-icons-react.mjs",
  );
  const tablerMap = _loadOptionalBarrel({
    barrelFilePath: tablerEntryPath,
  });
  if (tablerMap) {
    barrelRules.set("@tabler/icons-react", tablerMap);
  }

  return barrelRules;
}

/**
 * Vite plugin (test-mode only) that rewrites named imports from large barrel
 * packages (`@avandar/utils`, `@tabler/icons-react`, and `AvaUiProvider` from
 * `@avandar/ui`) to their underlying files, avoiding loading hundreds of
 * unused modules inside every isolated Vitest worker.
 *
 * Registered in `vite.config.ts` only when `mode === "test"`.
 */
export function createVitestOptimizeBarrelsPlugin(repoRootDir: string): Plugin {
  const barrelRules = _buildDefaultBarrelRules(repoRootDir);

  return {
    name: "vitest-optimize-barrels",
    enforce: "pre",
    transform(code, id) {
      if (id.includes("node_modules")) {
        return null;
      }
      const rewritten = rewriteBarrelImports({ code, barrelRules });
      return rewritten ? { code: rewritten, map: null } : null;
    },
  };
}
