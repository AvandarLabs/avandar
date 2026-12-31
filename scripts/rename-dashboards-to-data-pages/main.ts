/**
 * Renames `dashboard` to `data_page` in code, tests, SQL and file names.
 * Running it again changes nothing, so a branch that started before the rename
 * is brought up to date by merging and running it.
 *
 * Usage: node scripts/rename-dashboards-to-data-pages/main.ts [--check]
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
// oxlint-disable-next-line import/extensions -- Node strip-types needs .ts
import { renameMarkdown } from "./renameMarkdown.ts";
// oxlint-disable-next-line import/extensions -- Node strip-types needs .ts
import { renameSql } from "./renameSql.ts";
// oxlint-disable-next-line import/extensions -- Node strip-types needs .ts
import { renameTypeScript } from "./renameTypeScript.ts";
// oxlint-disable-next-line import/extensions -- Node strip-types needs .ts
import { RenameWords } from "./RenameWords/RenameWords.ts";

const SKIPPED_PATHS =
  /^(?:(?:scripts\/rename-dashboards-to-data-pages|supabase\/migrations|supabase\/migration-upgrade-tests|apps\/desktop\/migrations|apps\/desktop\/scripts\/gen-sqlite-migrations|apps\/ava-video-producer|agent-skills|\.agents|\.claude|\.impeccable|\.videos|public)\/|docs\/(?!architecture\/|rules\/|nomenclature\/|code-reviews\/|plugin-authoring|adding-new-data-source-types|dashboards-and-visualizations-inventory))|\.gen\.|(?:^|\/)messages\.ts$|^(?:PRODUCT|DESIGN|README|AGENTS|CLAUDE)\.md$|^pnpm-lock\.yaml$/u;

/** Files that name dashboards on purpose, so they are edited by hand. */
const OLD_NAME_PATHS =
  /^(?:docs\/architecture\/data-pages-rename-runbook\.md$|apps\/ava-cli\/src\/DataPagesCli\/|apps\/desktop\/sync\/syncable-tables\.ts$|shared\/models\/DataPage\/translateStoredNames\/|src\/db\/dexie\/dexieVersions\/(?:(?:__tests__\/)?dexieVersions\.(?:types\.|test\.|testFixtures\.)?|legacyDexieVersions\.)ts$|packages\/shared\/plugin-manifest\/src\/PluginManifest\/__tests__\/PluginManifestSchema\.aiTools\.test\.ts$|supabase\/storage\/published_buckets\.sql$|supabase\/tests\/database\/(?:function_bodies|data_pages\/old_snapshot_folder)\.test\.sql$)|\.oldNames\.test\.tsx?$/u;

const TEXT_FILE_REGEX =
  /\.(?:tsx?|mts|sql|po|md|css|toml|json|sh|ya?ml|m?js)$/u;

function _renameSource(
  options: Readonly<{ path: string; source: string }>,
): string | undefined {
  const { path, source } = options;
  if (/\.(?:ts|tsx|mts)$/u.test(path)) {
    return renameTypeScript({ fileName: path, source });
  }
  if (path.endsWith(".sql")) {
    return renameSql(source);
  }
  if (path.endsWith(".po")) {
    // Placeholders such as `{dashboardName}` come from the names of variables.
    return source.replace(
      /\{[^{}\s,]*dashboard[^{}\s,]*(?=[},])/giu,
      (text) => {
        return RenameWords.renameWords({ text, context: "code" });
      },
    );
  }
  if (path.endsWith(".md")) {
    return renameMarkdown(source);
  }
  if (path.endsWith(".css")) {
    return source
      .split(/(\/\*[\s\S]*?\*\/)/u)
      .map((part) => {
        return part.startsWith("/*")
          ? RenameWords.renameComment(part)
          : RenameWords.renameValue(part);
      })
      .join("");
  }
  if (/\.(?:toml|sh|ya?ml)$/u.test(path)) {
    return RenameWords.renameConfig(source);
  }
  if (/\.(?:json|js|mjs)$/u.test(path)) {
    return RenameWords.renameValue(source);
  }
  return undefined;
}

function _processPath(
  options: Readonly<{ path: string; isCheck: boolean }>,
): boolean {
  const { isCheck, path } = options;
  const nextPath = RenameWords.renamePath(path);
  const source = TEXT_FILE_REGEX.test(path)
    ? readFileSync(path, "utf8")
    : undefined;
  const nextSource =
    source !== undefined && /dashboard/iu.test(source)
      ? _renameSource({ path, source })
      : undefined;
  const hasNewSource = nextSource !== undefined && nextSource !== source;
  if (!hasNewSource && nextPath === path) {
    return false;
  }
  if (isCheck) {
    console.log(path);
    return true;
  }
  if (hasNewSource) {
    writeFileSync(path, nextSource);
  }
  if (nextPath !== path) {
    if (existsSync(nextPath)) {
      throw new Error(`Both ${path} and ${nextPath} exist.`);
    }
    mkdirSync(dirname(nextPath), { recursive: true });
    execFileSync("git", ["mv", path, nextPath]);
  }
  return true;
}

function _main(): void {
  const isCheck = process.argv.includes("--check");
  const paths = execFileSync("git", ["ls-files", "-z"], {
    encoding: "utf8",
    maxBuffer: 1e8,
  })
    .split("\0")
    .filter((path) => {
      return (
        path.length > 0 &&
        !SKIPPED_PATHS.test(path) &&
        !OLD_NAME_PATHS.test(path) &&
        existsSync(path)
      );
    });
  const numChanged = paths.filter((path) => {
    return _processPath({ path, isCheck });
  }).length;
  console.log(`${numChanged} files ${isCheck ? "would change" : "changed"}.`);
  if (isCheck && numChanged > 0) {
    process.exitCode = 1;
  }
}

_main();
