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
export type BarrelExportMap = Map<string, BarrelExportTarget>;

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
  return specifier.startsWith(".")
    ? path.resolve(barrelDir, specifier)
    : specifier;
}

function _parseReExportSpecifier(options: {
  rawSpecifier: string;
  targetPath: string;
}): { exportedName: string; target: BarrelExportTarget } | undefined {
  const { rawSpecifier, targetPath } = options;
  const trimmedSpecifier = rawSpecifier.trim();
  if (trimmedSpecifier === "" || trimmedSpecifier.startsWith("type ")) {
    return undefined;
  }
  const aliasMatch = ALIAS_SPECIFIER_PATTERN.exec(trimmedSpecifier);
  if (aliasMatch) {
    const originalName = aliasMatch[1]!;
    const exportedName = aliasMatch[2]!;
    return {
      exportedName,
      target: {
        exportKind: originalName === "default" ? "default" : "named",
        originalName,
        targetPath,
      },
    };
  }
  return {
    exportedName: trimmedSpecifier,
    target: {
      exportKind: "named",
      originalName: trimmedSpecifier,
      targetPath,
    },
  };
}

function _parseBarrelReExports(
  options: Readonly<{
    barrelSource: string;
    barrelDir: string;
    aliasPrefixes?: Readonly<Record<string, string>>;
  }>,
): BarrelExportMap {
  const { barrelSource, barrelDir, aliasPrefixes = {} } = options;
  const exportMap: BarrelExportMap = new Map();

  Array.from(barrelSource.matchAll(RE_EXPORT_PATTERN)).forEach((match) => {
    const specifierList = match[1] ?? "";
    const rawFromPath = match[2] ?? "";
    const targetPath = _buildTargetPath({
      specifier: rawFromPath,
      barrelDir,
      aliasPrefixes,
    });
    specifierList.split(",").forEach((rawSpecifier) => {
      const parsedEntry = _parseReExportSpecifier({ rawSpecifier, targetPath });
      if (parsedEntry) {
        exportMap.set(parsedEntry.exportedName, parsedEntry.target);
      }
    });
  });

  return exportMap;
}

function _escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function _isMockedPackageInFile(options: {
  code: string;
  packageName: string;
}): boolean {
  const { code, packageName } = options;
  return (
    code.includes(`vi.mock("${packageName}"`) ||
    code.includes(`vi.mock('${packageName}'`) ||
    code.includes(`vi.doMock("${packageName}"`) ||
    code.includes(`vi.doMock('${packageName}'`)
  );
}

type PartitionedImportSpecifiers = {
  defaultImports: string[];
  namedByTarget: Map<string, string[]>;
  keptSpecifiers: string[];
};

function _addClassifiedSpecifier(options: {
  specifier: string;
  exportMap: ReadonlyMap<string, BarrelExportTarget>;
  partition: PartitionedImportSpecifiers;
}): void {
  const { specifier, exportMap, partition } = options;
  if (specifier.startsWith("type ")) {
    partition.keptSpecifiers.push(specifier);
    return;
  }
  const aliasMatch = ALIAS_SPECIFIER_PATTERN.exec(specifier);
  const importedName = aliasMatch ? aliasMatch[1]! : specifier;
  const localName = aliasMatch ? aliasMatch[2]! : specifier;
  const target = exportMap.get(importedName);
  if (!target) {
    partition.keptSpecifiers.push(specifier);
    return;
  }
  if (target.exportKind === "default") {
    partition.defaultImports.push(
      `import ${localName} from ${JSON.stringify(target.targetPath)};`,
    );
    return;
  }
  const binding =
    target.originalName === localName
      ? localName
      : `${target.originalName} as ${localName}`;
  const existingBindings = partition.namedByTarget.get(target.targetPath) ?? [];
  partition.namedByTarget.set(target.targetPath, [
    ...existingBindings,
    binding,
  ]);
}

function _partitionImportSpecifiers(options: {
  specifierList: string;
  exportMap: ReadonlyMap<string, BarrelExportTarget>;
}): PartitionedImportSpecifiers {
  const { specifierList, exportMap } = options;
  const partition: PartitionedImportSpecifiers = {
    defaultImports: [],
    namedByTarget: new Map(),
    keptSpecifiers: [],
  };

  specifierList
    .split(",")
    .map((part) => {
      return part.trim();
    })
    .filter((part) => {
      return part !== "";
    })
    .forEach((specifier) => {
      _addClassifiedSpecifier({ specifier, exportMap, partition });
    });

  return partition;
}

function _buildRewrittenStatements(options: {
  specifierList: string;
  packageName: string;
  exportMap: ReadonlyMap<string, BarrelExportTarget>;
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

function _indentReplacement(options: {
  replacement: string;
  indent: string;
}): string {
  const { replacement, indent } = options;
  return replacement
    .split("\n")
    .map((line) => {
      return `${indent}${line}`;
    })
    .join("\n");
}

function _rewriteBarrelImports(
  options: Readonly<{
    code: string;
    barrelRules: ReadonlyMap<string, ReadonlyMap<string, BarrelExportTarget>>;
  }>,
): string | undefined {
  const { code, barrelRules } = options;
  const matchedPackages = Array.from(barrelRules.keys()).filter(
    (packageName) => {
      return (
        code.includes(packageName) &&
        !_isMockedPackageInFile({ code, packageName })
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
      const replacement = exportMap
        ? _buildRewrittenStatements({ specifierList, packageName, exportMap })
        : undefined;
      if (!replacement) {
        return fullMatch;
      }
      hasChanged = true;
      const indentedReplacement = _indentReplacement({ replacement, indent });
      return `${linePrefix}${indentedReplacement}`;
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
  const parsedExportMap = _parseBarrelReExports({
    barrelSource: readFileSync(barrelFilePath, "utf-8"),
    barrelDir: path.dirname(barrelFilePath),
    aliasPrefixes,
  });
  return allowedExports
    ? new Map(
        Array.from(parsedExportMap.entries()).filter(([exportName]) => {
          return allowedExports.has(exportName);
        }),
      )
    : parsedExportMap;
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

function _createPlugin(repoRootDir: string): Plugin {
  const barrelRules = _buildDefaultBarrelRules(repoRootDir);

  return {
    name: "vitest-optimize-barrels",
    enforce: "pre",
    transform: (code, id) => {
      if (id.includes("node_modules")) {
        return undefined;
      }
      const rewritten = _rewriteBarrelImports({ code, barrelRules });
      return rewritten ? { code: rewritten, map: null } : undefined;
    },
  };
}

/**
 * Test-mode Vite barrel-import optimizer that rewrites static named imports
 * from large barrel packages (`@avandar/utils`, `@tabler/icons-react`, and
 * `AvaUiProvider` from `@avandar/ui`) to their underlying files, avoiding
 * loading hundreds of unused modules in isolated Vitest workers.
 *
 * Add `VitestOptimizeBarrels.createPlugin(...)` to the Vite `plugins` array
 * when `mode === "test"`.
 */
export const VitestOptimizeBarrels = {
  createPlugin: _createPlugin,
  parseBarrelReExports: _parseBarrelReExports,
  rewriteBarrelImports: _rewriteBarrelImports,
};
