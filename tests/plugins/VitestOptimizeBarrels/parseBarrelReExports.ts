import path from "node:path";

/** One target entry inside a barrel module's re-export map. */
export type BarrelExportTarget = {
  exportKind: "default" | "named";
  originalName: string;
  targetPath: string;
};

/** Lookup from exported symbol name to its direct target module. */
export type BarrelExportMap = Map<string, BarrelExportTarget>;

/** Matches an `original as alias` re-export or import specifier. */
export const ALIAS_SPECIFIER_PATTERN = /^(\w+)\s+as\s+(\w+)$/;

const RE_EXPORT_PATTERN = /export\s*\{([^}]+)\}\s*from\s*["']([^"']+)["']/g;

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

/** Parses `export { ... } from "..."` statements from a barrel module. */
export function parseBarrelReExports(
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
