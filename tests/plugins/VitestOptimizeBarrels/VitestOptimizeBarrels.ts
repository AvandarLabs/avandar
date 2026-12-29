import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  ALIAS_SPECIFIER_PATTERN,
  parseBarrelReExports,
} from "./parseBarrelReExports";
import type {
  BarrelExportMap,
  BarrelExportTarget,
} from "./parseBarrelReExports";
import type { Plugin } from "vite";

export type { BarrelExportMap, BarrelExportTarget };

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

type ReplaceBarrelImportMatchOptions = {
  fullMatch: string;
  linePrefix: string;
  indent: string;
  specifierList: string;
  packageName: string;
  barrelRules: ReadonlyMap<string, ReadonlyMap<string, BarrelExportTarget>>;
};

function _replaceBarrelImportMatch(options: ReplaceBarrelImportMatchOptions): {
  text: string;
  changed: boolean;
} {
  const {
    fullMatch,
    linePrefix,
    indent,
    specifierList,
    packageName,
    barrelRules,
  } = options;
  const exportMap = barrelRules.get(packageName);
  const replacement = exportMap
    ? _buildRewrittenStatements({ specifierList, packageName, exportMap })
    : undefined;
  if (!replacement) {
    return { text: fullMatch, changed: false };
  }
  const indentedReplacement = _indentReplacement({ replacement, indent });
  return { text: `${linePrefix}${indentedReplacement}`, changed: true };
}

function _buildMatchedBarrelImportPattern(options: {
  code: string;
  barrelRules: ReadonlyMap<string, ReadonlyMap<string, BarrelExportTarget>>;
}): RegExp | undefined {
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
  return new RegExp(
    `(^|\\n)([ \\t]*)import\\s*\\{([^}]+)\\}\\s*from\\s*["'](${packageUnion})["']\\s*;?`,
    "g",
  );
}

function _rewriteBarrelImports(
  options: Readonly<{
    code: string;
    barrelRules: ReadonlyMap<string, ReadonlyMap<string, BarrelExportTarget>>;
  }>,
): string | undefined {
  const { code, barrelRules } = options;
  const importPattern = _buildMatchedBarrelImportPattern({ code, barrelRules });
  if (!importPattern) {
    return undefined;
  }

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
      const result = _replaceBarrelImportMatch({
        fullMatch,
        linePrefix,
        indent,
        specifierList,
        packageName,
        barrelRules,
      });
      if (result.changed) {
        hasChanged = true;
      }
      return result.text;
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
  const parsedExportMap = parseBarrelReExports({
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
  /** Creates plugin. */
  createPlugin: _createPlugin,
  /** Parses barrel re exports. */
  parseBarrelReExports,
  /**
   * Rewrite barrel imports used by the vitest optimize barrels test assertions.
   */
  rewriteBarrelImports: _rewriteBarrelImports,
};
