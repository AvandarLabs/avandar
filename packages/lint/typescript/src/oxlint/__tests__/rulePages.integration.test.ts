import { existsSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { expect, it } from "vitest";
import plugin from "../index";
import type { ESLint } from "eslint";

/*
 * Every rule page a diagnostic or the rule-page index points to must exist,
 * so renaming or deleting a page cannot leave a dead link behind.
 */

const ROOT: string = resolve(import.meta.dirname, "../../../../../..");
const RULE_PAGES_DIRECTORY = "packages/lint/docs/rules";
const README_PATH: string = join(ROOT, RULE_PAGES_DIRECTORY, "README.md");
const GITHUB_BLOB_PREFIX =
  "https://github.com/AvandarLabs/avandar/blob/develop/";
const MESSAGE_PAGE_PATTERN = /packages\/lint\/docs\/rules\/[\w.-]+\.md/g;
const MARKDOWN_LINK_PATTERN = /\]\(([^)\s#]+\.md)(?:#[^)\s]*)?\)/g;

type RuleMeta = Readonly<{
  docs?: { url?: string };
  messages?: Readonly<Record<string, string>>;
}>;

/** Lists `rule name: page path` for each page a rule's metadata names. */
function _listRulePageReferences(): string[] {
  const rules = (plugin as unknown as ESLint.Plugin).rules ?? {};
  return Object.entries(rules).flatMap(([ruleName, rule]) => {
    const meta = (rule as { meta?: RuleMeta }).meta ?? {};
    const messagePaths = Object.values(meta.messages ?? {}).flatMap(
      (message) => {
        return message.match(MESSAGE_PAGE_PATTERN) ?? [];
      },
    );
    const url = meta.docs?.url ?? "";
    const urlPaths = url.startsWith(GITHUB_BLOB_PREFIX)
      ? [url.slice(GITHUB_BLOB_PREFIX.length).replace(/#.*$/, "")]
      : [];
    return [...new Set([...messagePaths, ...urlPaths])].map((path) => {
      return `${ruleName}: ${path}`;
    });
  });
}

/** Lists the repo-relative path of each page the README index links to. */
function _listReadmePagePaths(): string[] {
  const readme = readFileSync(README_PATH, "utf8");
  return [...readme.matchAll(MARKDOWN_LINK_PATTERN)].map((match) => {
    return relative(ROOT, resolve(dirname(README_PATH), match[1] ?? ""));
  });
}

const RULE_PAGE_REFERENCES: string[] = _listRulePageReferences();
const README_PAGE_PATHS: string[] = _listReadmePagePaths();

it("finds a rule page reference in at least ten rules", () => {
  expect(RULE_PAGE_REFERENCES.length).toBeGreaterThanOrEqual(10);
});

it.each(RULE_PAGE_REFERENCES)("resolves the rule page of %s", (reference) => {
  const path = reference.slice(reference.indexOf(": ") + 2);
  expect(existsSync(join(ROOT, path)), path).toBe(true);
});

it("finds a page link in the README index", () => {
  expect(README_PAGE_PATHS.length).toBeGreaterThanOrEqual(10);
});

it.each(README_PAGE_PATHS)("resolves the README index link to %s", (path) => {
  expect(existsSync(join(ROOT, path)), path).toBe(true);
});
