import { readFile } from "node:fs/promises";
import path from "node:path";
import { normalizePath, parseAst } from "vite";
import type { Plugin } from "vite";

const TABLER_PACKAGE = "@tabler/icons-react";

/** One `export { default as IconA, ... } from './icons/IconA.mjs'` line. */
const ICON_EXPORT =
  /export\s*\{([^}]+)\}\s*from\s*['"](\.\/icons\/[^'"]+)['"]/g;

/** The file that defines each icon, by every name the package exports it as. */
async function _readIconFiles(
  packageEntry: string,
): Promise<Map<string, string>> {
  const source = await readFile(packageEntry, "utf8");
  const directory = path.dirname(packageEntry);
  return new Map(
    Array.from(source.matchAll(ICON_EXPORT)).flatMap(([, names, file]) => {
      const iconFile = normalizePath(path.join(directory, file));
      return Array.from(names.matchAll(/default\s+as\s+(\w+)/g)).map(
        ([, name]) => {
          return [name, iconFile] as const;
        },
      );
    }),
  );
}

/**
 * Replaces each import of icons from the package with imports of the icons'
 * own files. An import that asks for anything else stays as it is.
 */
function _rewriteIconImports({
  code,
  iconFiles,
}: Readonly<{
  code: string;
  iconFiles: ReadonlyMap<string, string>;
}>): string {
  // From the last statement up, so earlier offsets stay valid.
  return parseAst(code).body.reduceRight((rewritten, statement) => {
    // Rollup gives every node its offsets, but its types omit them here.
    const start = "start" in statement ? statement.start : undefined;
    const end = "end" in statement ? statement.end : undefined;
    if (
      typeof start !== "number" ||
      typeof end !== "number" ||
      statement.type !== "ImportDeclaration" ||
      statement.source.value !== TABLER_PACKAGE ||
      statement.specifiers.length === 0
    ) {
      return rewritten;
    }
    const imports = statement.specifiers.flatMap((specifier) => {
      const iconFile =
        specifier.type === "ImportSpecifier" &&
        specifier.imported.type === "Identifier"
          ? iconFiles.get(specifier.imported.name)
          : undefined;
      return iconFile === undefined
        ? []
        : [`import ${specifier.local.name} from ${JSON.stringify(iconFile)};`];
    });
    return imports.length === statement.specifiers.length
      ? `${rewritten.slice(0, start)}${imports.join(" ")}${rewritten.slice(end)}`
      : rewritten;
  }, code);
}

/**
 * Points imports from `@tabler/icons-react` straight at the file of each
 * icon, so a build reads those few files and not the thousands the package
 * holds. Source keeps importing from the package, whose icon files have no
 * types of their own.
 *
 * Used by `makeShowcaseViteConfigFromAppRoot` for watched and one-off builds.
 */
export function createTablerIconImportPlugin(): Plugin {
  const iconFilesByEntry = new Map<string, Promise<Map<string, string>>>();
  return {
    name: "showcase-tabler-icon-imports",
    // Runs after Vite has compiled TypeScript, so the code is plain JavaScript.
    transform: {
      filter: {
        id: { include: /\.[cm]?[jt]sx?$/, exclude: /\/node_modules\// },
        code: TABLER_PACKAGE,
      },
      // A method, not an arrow: `this` is the plugin context.
      async handler(code, id) {
        const entry = await this.resolve(TABLER_PACKAGE, id);
        if (!entry) {
          return undefined;
        }
        const iconFiles =
          iconFilesByEntry.get(entry.id) ?? _readIconFiles(entry.id);
        iconFilesByEntry.set(entry.id, iconFiles);
        const rewritten = _rewriteIconImports({
          code,
          iconFiles: await iconFiles,
        });
        return rewritten === code ? undefined : { code: rewritten, map: null };
      },
    },
  };
}
