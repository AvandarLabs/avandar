import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";

type OxlintRules = Record<string, unknown>;

type OxlintOverride = Record<string, unknown> & {
  plugins?: string[];
  rules?: OxlintRules;
};

type OxlintConfig = Record<string, unknown> & {
  plugins: string[];
  jsPlugins: unknown[];
  rules: OxlintRules;
  overrides: OxlintOverride[];
  options?: Record<string, unknown>;
};

/** A root `jsPlugins` entry that names its plugin. */
type NamedPlugin = { name: string; specifier: string };

const ROOT: string = resolve(import.meta.dirname, "../../../../../..");
const requireFromRoot: NodeJS.Require = createRequire(
  join(ROOT, "package.json"),
);

function _isNamedPlugin(plugin: unknown): plugin is NamedPlugin {
  return (
    typeof plugin === "object" &&
    plugin !== null &&
    "name" in plugin &&
    typeof plugin.name === "string" &&
    "specifier" in plugin &&
    typeof plugin.specifier === "string"
  );
}

/**
 * Copies a plugin entry with its specifier made absolute, so the copy loads
 * it from a directory with no `node_modules` of its own.
 */
function _buildPluginWithAbsoluteSpecifier(
  plugin: Readonly<NamedPlugin>,
): NamedPlugin {
  const specifier = plugin.specifier.startsWith(".")
    ? resolve(ROOT, plugin.specifier)
    : requireFromRoot.resolve(plugin.specifier);
  return { ...plugin, specifier };
}

/** Keeps core rules and rules whose plugin namespace stays loaded. */
function _keepLoadedRules(
  options: Readonly<{
    rules: Readonly<OxlintRules> | undefined;
    namespaces: ReadonlySet<string>;
  }>,
): OxlintRules | undefined {
  return options.rules
    ? Object.fromEntries(
        Object.entries(options.rules).filter(([name]) => {
          const separator = name.lastIndexOf("/");
          return (
            separator < 0 || options.namespaces.has(name.slice(0, separator))
          );
        }),
      )
    : undefined;
}

/**
 * Keeps the root `jsPlugins` entries named in `jsPluginNames`, each with an
 * absolute specifier. Throws when a name matches no entry, so a renamed root
 * plugin cannot silently drop out of a test.
 */
function _keepNamedPlugins(
  options: Readonly<{
    jsPlugins: readonly unknown[];
    jsPluginNames: ReadonlySet<string>;
  }>,
): NamedPlugin[] {
  const keptPlugins = options.jsPlugins.flatMap((plugin) => {
    return _isNamedPlugin(plugin) && options.jsPluginNames.has(plugin.name)
      ? [plugin]
      : [];
  });
  if (keptPlugins.length !== options.jsPluginNames.size) {
    throw new Error(
      `The root jsPlugins lack one of: ${[...options.jsPluginNames].join(", ")}`,
    );
  }
  return keptPlugins.map(_buildPluginWithAbsoluteSpecifier);
}

/**
 * Writes a copy of the root oxlint configuration to `directory`, so its
 * override paths match fixtures at the same relative paths. Use it when a
 * test lints fixtures under the root rules but its fixtures can only be
 * reported by some JS plugins, for example to check native fixes.
 *
 * The copy loads only the JS plugins in `jsPluginNames`, each from an
 * absolute path, and drops the rules of every other JS plugin. Each JS plugin
 * adds its import time to every oxlint run, which dominates the run on a busy
 * CI runner.
 */
export function writeRootConfigCopy({
  directory,
  jsPluginNames,
  typeAware,
}: Readonly<{
  directory: string;
  jsPluginNames: ReadonlySet<string>;
  typeAware: boolean;
}>): void {
  const { $schema: _schema, ...config } = JSON.parse(
    readFileSync(join(ROOT, ".oxlintrc.json"), "utf8"),
  ) as OxlintConfig & { $schema?: string };
  const namespaces = new Set([
    ...config.plugins,
    ...config.overrides.flatMap((override) => {
      return override.plugins ?? [];
    }),
    ...jsPluginNames,
  ]);
  const copy: OxlintConfig = {
    ...config,
    jsPlugins: _keepNamedPlugins({
      jsPlugins: config.jsPlugins,
      jsPluginNames,
    }),
    rules: _keepLoadedRules({ rules: config.rules, namespaces }) ?? {},
    overrides: config.overrides.map((override) => {
      const rules = _keepLoadedRules({ rules: override.rules, namespaces });
      return { ...override, rules };
    }),
    options: { ...config.options, typeAware },
  };
  writeFileSync(join(directory, ".oxlintrc.json"), JSON.stringify(copy));
}
