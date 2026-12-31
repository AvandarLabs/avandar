import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import react from "@vitejs/plugin-react";
import ts from "typescript";
import { build } from "vite";
import tsconfigPaths from "vite-tsconfig-paths";
import type { Catalog } from "@avandar/sync";
import type { Plugin } from "vite";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
type ClientModule = { path: string; factories: number };
type DiscoveryOptions = { root?: string; modules?: readonly ClientModule[] };
type BuildContext = { root: string; directory: string; entry: string };
const PLATFORM_MODULE = `const forbidden = () => {throw new Error("Platform access during client collection");};
export const AvaSupabase = {db: forbidden, getAPIURL: forbidden, getEdgeFunctionsURL: forbidden};
export const createUsableServiceClient = client => client;
export const createServerApiClient = () => forbidden;
export const APIClient = forbidden;
export const AuthClient = new Proxy({}, {get: forbidden});
export const AvaQueryClient = AuthClient;
export class SessionExpiredError extends Error {}
export const UserClient = AuthClient;
export const UserProfileDBReadToModelReadSchema = {parse: forbidden};
export const DuckDbClient = AuthClient;
export const LocalDatasetClient = AuthClient;
export const DatasetOriginalFileStorageClient = AuthClient;
export const DatasetParquetStorageClient = AuthClient;
export const PublicDatasetParquetStorageClient = AuthClient;
export const PublicMapSnapshotStorageClient = AuthClient;`;

function _unsupportedFactory(file: string): never {
  throw new Error(
    `Unsupported factory at ${file}. Use a named createRdbCrudClient import and call it directly at module scope.`,
  );
}

function _factoryNames(source: ts.SourceFile): Set<string> {
  return new Set(
    source.statements.flatMap((node) => {
      if (
        !ts.isImportDeclaration(node) ||
        node.importClause?.isTypeOnly ||
        !ts.isStringLiteral(node.moduleSpecifier) ||
        !/\/RdbCrudClient\/createRdbCrudClient(?:\.ts)?$/.test(
          node.moduleSpecifier.text,
        )
      ) {
        return [];
      }
      const bindings = node.importClause?.namedBindings;
      if (bindings && ts.isNamespaceImport(bindings)) {
        _unsupportedFactory(source.fileName);
      }
      return bindings && ts.isNamedImports(bindings)
        ? bindings.elements
            .filter((binding) => {
              return (
                !binding.isTypeOnly &&
                (binding.propertyName ?? binding.name).text ===
                  "createRdbCrudClient"
              );
            })
            .map((binding) => {
              return binding.name.text;
            })
        : [];
    }),
  );
}

function _readModule(path: string): ClientModule[] {
  const text = readFileSync(path, "utf8");
  if (!text.includes("createRdbCrudClient")) {
    return [];
  }
  const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true);
  const names = _factoryNames(source);
  const unused = new Set(names);
  let factories = 0;
  const visit = (node: ts.Node): void => {
    if (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      names.has(node.expression.text)
    ) {
      unused.delete(node.expression.text);
      factories += 1;
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  if (unused.size) {
    _unsupportedFactory(path);
  }
  return factories ? [{ path, factories }] : [];
}

function _platformPlugin(): Plugin {
  return {
    name: "sync-collection-platform-boundaries",
    enforce: "pre",
    resolveId: (id) => {
      if (id.includes("?worker")) {
        return "\0sync-worker";
      }
      if (
        /\/(?:AvaSupabase|createUsableServiceClient|APIClient|AvaQueryClient|AuthClient|UserClient|DuckDbClient|LocalDatasetClient|DatasetOriginalFileStorageClient|DatasetParquetStorageClient|PublicDatasetParquetStorageClient|PublicMapSnapshotStorageClient)(?:\.ts)?$/.test(
          id,
        ) ||
        /^\$\/ServerApiClient(?:\/index\.ts)?$/.test(id)
      ) {
        return `\0sync-boundary:${id}`;
      }
      return undefined;
    },
    load: (id) => {
      if (id === "\0sync-worker") {
        return 'export default class {constructor() {throw new Error("Worker access during client collection");}}';
      }
      return id.startsWith("\0sync-boundary:") ? PLATFORM_MODULE : undefined;
    },
  };
}

function _writeEntry({
  root,
  entry,
  modules,
}: BuildContext & { modules: readonly ClientModule[] }): void {
  const schemaFiles = readdirSync(join(root, "supabase/schemas"))
    .filter((name) => {
      return name.endsWith(".sql");
    })
    .sort()
    .map((name) => {
      return readFileSync(join(root, "supabase/schemas", name), "utf8");
    });
  const runtime = join(root, "packages/shared/sync/src/register/register.ts");
  writeFileSync(
    entry,
    [
      ...modules.map(({ path }) => {
        return `import ${JSON.stringify(path)};`;
      }),
      `import {collect, getRegistrationCount} from ${JSON.stringify(runtime)};`,
      `import {readSchemaFacts} from ${JSON.stringify(join(root, "apps/desktop/scripts/gen-sqlite-migrations/readSchemaFacts/readSchemaFacts.ts"))};`,
      `import {AccessTables} from ${JSON.stringify(join(root, "shared/sync/AccessTables.ts"))};`,
      `if (getRegistrationCount() !== ${modules.reduce((count, module) => {
        return count + module.factories;
      }, 0)}) throw new Error("A factory call did not register at module load. Export a module-level client.");`,
      `const facts = readSchemaFacts(${JSON.stringify(schemaFiles)});`,
      `AccessTables.check({schemaTables: facts.tables.map(table => table.name), helperTables: []});`,
      `export default AccessTables.apply(collect(facts));`,
    ].join("\n"),
  );
}

async function _buildCollection({
  root,
  directory,
  entry,
}: BuildContext): Promise<void> {
  await build({
    root,
    configFile: false,
    envFile: false,
    publicDir: false,
    logLevel: "silent",
    mode: "sync-collect",
    plugins: [
      _platformPlugin(),
      ...react({
        exclude: /sync-collect-[^/]+\/entry\.ts$/,
        babel: { plugins: ["@lingui/babel-plugin-lingui-macro"] },
      }),
      tsconfigPaths({ projects: [join(root, "tsconfig.base.json")] }),
    ],
    ssr: { noExternal: [/^@avandar\//, "node-sql-parser"] },
    build: {
      ssr: entry,
      outDir: directory,
      emptyOutDir: false,
      minify: false,
      rollupOptions: {
        output: { entryFileNames: "catalog.mjs", inlineDynamicImports: true },
      },
    },
  });
}

function _getClientModulesFromRoot(root: string = ROOT): ClientModule[] {
  return ["src", "shared"]
    .flatMap((directory) => {
      return readdirSync(join(root, directory), {
        recursive: true,
        withFileTypes: true,
      });
    })
    .filter((entry) => {
      return (
        entry.isFile() &&
        /\.tsx?$/.test(entry.name) &&
        !/\.(?:test|gen)\./.test(entry.name) &&
        !entry.parentPath.includes("__tests__")
      );
    })
    .flatMap((entry) => {
      return _readModule(join(entry.parentPath, entry.name));
    })
    .sort((a, b) => {
      return a.path.localeCompare(b.path);
    });
}

async function _discoverClients(
  options: DiscoveryOptions = {},
): Promise<Catalog> {
  const root = options.root ?? ROOT;
  const modules = options.modules ?? _getClientModulesFromRoot(root);
  mkdirSync(join(root, ".temp"), { recursive: true });
  const directory = mkdtempSync(join(root, ".temp/sync-collect-"));
  const context = { root, directory, entry: join(directory, "entry.ts") };
  try {
    _writeEntry({ ...context, modules });
    await _buildCollection(context);
    const module = (await import(
      pathToFileURL(join(directory, "catalog.mjs")).href
    )) as { default: Catalog };
    return module.default;
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

async function _generateCatalog(
  options: DiscoveryOptions & { check?: boolean; output?: string } = {},
): Promise<Catalog> {
  const catalog = await _discoverClients(options);
  const output =
    options.output ??
    join(options.root ?? ROOT, "shared/sync/catalog.gen.json");
  const bytes = `${JSON.stringify(catalog, null, 2)}\n`;
  if (options.check) {
    const existing = (() => {
      try {
        return readFileSync(output, "utf8");
      } catch {
        return undefined;
      }
    })();
    if (existing !== bytes) {
      throw new Error(
        "Stale sync catalog. Run pnpm sync:generate and commit the generated output.",
      );
    }
  } else {
    writeFileSync(output, bytes);
  }
  return catalog;
}

/** Collects factory metadata and emits the local sync catalog. */
export const CatalogGenerator = {
  /**
   * Finds source paths and direct factory-call counts for isolated client
   * discovery.
   */
  getClientModulesFromRoot: _getClientModulesFromRoot,
  /**
   * Returns the validated catalog from an isolated discovery build that
   * uses the real factories without network, auth, or UI access.
   */
  discoverClients: _discoverClients,
  /**
   * Writes or checks the canonical catalog bytes and returns the catalog,
   * for example during drift verification.
   */
  generateCatalog: _generateCatalog,
};

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const catalog = await CatalogGenerator.generateCatalog({
    check: process.argv.includes("--check"),
  });
  console.info(
    `Sync catalog: ${catalog.tables.length} tables, ${
      catalog.tables.filter((table) => {
        return table.standard;
      }).length
    } standard clients.`,
  );
}
