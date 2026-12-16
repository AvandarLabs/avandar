import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { expect, it } from "vitest";
import plugin from "../index";
import type { ESLint } from "eslint";

/*
 * Every rule page a diagnostic, a rule's metadata or another rule page points
 * to must exist, with the heading a link's anchor names, and every page must
 * be listed in the README index. Renaming or deleting a page or a heading
 * then cannot leave a dead link behind.
 */

const ROOT: string = resolve(import.meta.dirname, "../../../../../..");
const RULE_PAGES_DIRECTORY = "packages/lint/docs/rules";
const README_PATH = `${RULE_PAGES_DIRECTORY}/README.md`;
const GITHUB_BLOB_PREFIX =
  "https://github.com/AvandarLabs/avandar/blob/develop/";
const MESSAGE_PAGE_PATTERN = /packages\/lint\/docs\/rules\/[\w.-]+\.md/g;
const MARKDOWN_LINK_PATTERN = /\]\((?!https?:)([^)\s#]*)(?:#([^)\s]*))?\)/g;
const HEADING_PATTERN = /^#{1,6}\s+(.+)$/gm;
const FENCE_PATTERN = /^ {0,3}(`{3,}|~{3,})/;

type RuleMeta = Readonly<{
  docs?: { url?: string };
  messages?: Readonly<Record<string, string>>;
}>;

/** A link to a rule page: who links, the repo-relative page, any anchor. */
type PageLink = Readonly<{ source: string; path: string; anchor?: string }>;

function _listRuleMetas(): ReadonlyArray<
  Readonly<{ rule: string }> & RuleMeta
> {
  const rules = (plugin as unknown as ESLint.Plugin).rules ?? {};
  return Object.entries(rules).map(([rule, definition]) => {
    return { rule, ...((definition as { meta?: RuleMeta }).meta ?? {}) };
  });
}

/** Splits a documentation URL into the repo-relative path and its anchor. */
function _createPageLinkFromUrl({
  source,
  url,
}: {
  source: string;
  url: string;
}): PageLink {
  const [path = "", anchor] = url.slice(GITHUB_BLOB_PREFIX.length).split("#");
  return { source, path, anchor };
}

/** Lists each page a rule's messages or documentation URL names. */
function _listRulePageLinks(): PageLink[] {
  return _listRuleMetas().flatMap((meta) => {
    const messagePaths = Object.values(meta.messages ?? {}).flatMap(
      (message) => {
        return message.match(MESSAGE_PAGE_PATTERN) ?? [];
      },
    );
    const url = meta.docs?.url;
    const urlLinks =
      url?.startsWith(GITHUB_BLOB_PREFIX) === true
        ? [_createPageLinkFromUrl({ source: meta.rule, url })]
        : [];
    return [
      ...[...new Set(messagePaths)].map((path) => {
        return { source: meta.rule, path };
      }),
      ...urlLinks,
    ];
  });
}

function _listRulePageFiles(): string[] {
  return readdirSync(join(ROOT, RULE_PAGES_DIRECTORY))
    .filter((name) => {
      return name.endsWith(".md");
    })
    .map((name) => {
      return `${RULE_PAGES_DIRECTORY}/${name}`;
    });
}

/** Lists the relative Markdown links in `text`, resolved from `source`. */
function _listMarkdownLinks({
  source,
  text,
}: {
  source: string;
  text: string;
}): PageLink[] {
  return [...text.matchAll(MARKDOWN_LINK_PATTERN)]
    .filter(([, target = ""]) => {
      return target === "" || target.endsWith(".md");
    })
    .map(([, target = "", anchor]) => {
      const path =
        target === ""
          ? source
          : relative(ROOT, resolve(dirname(join(ROOT, source)), target));
      return { source, path, anchor };
    });
}

function _listRulePageDocumentLinks(): PageLink[] {
  return _listRulePageFiles().flatMap((source) => {
    return _listMarkdownLinks({
      source,
      text: readFileSync(join(ROOT, source), "utf8"),
    });
  });
}

/** Builds the anchor GitHub gives a heading, such as `#pages`. */
function _buildHeadingAnchor(heading: string): string {
  return heading
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, "")
    .replace(/\s/g, "-");
}

/**
 * Drops the lines inside fenced code blocks, so a `#` comment in a shell or
 * Markdown sample is not read as a heading. A fence closes only on the same
 * character, backtick or tilde, that opened it.
 */
function _removeFencedCode(text: string): string {
  const { keptLines } = text.split("\n").reduce(
    (state, line) => {
      const fence = FENCE_PATTERN.exec(line)?.[1]?.charAt(0);
      if (state.openFence === undefined) {
        return fence === undefined
          ? { ...state, keptLines: [...state.keptLines, line] }
          : { ...state, openFence: fence };
      }
      return fence === state.openFence
        ? { ...state, openFence: undefined }
        : state;
    },
    { keptLines: [] as string[], openFence: undefined as string | undefined },
  );
  return keptLines.join("\n");
}

/**
 * Lists the anchors GitHub gives the headings in `text`, adding `-1`, `-2`
 * and so on to a repeated heading's anchor, as GitHub does.
 */
function _listHeadingAnchorsFromText(text: string): string[] {
  const baseAnchors = [
    ..._removeFencedCode(text).matchAll(HEADING_PATTERN),
  ].map(([, heading = ""]) => {
    return _buildHeadingAnchor(heading);
  });
  return baseAnchors.map((anchor, index) => {
    const repeatCount = baseAnchors.slice(0, index).filter((earlier) => {
      return earlier === anchor;
    }).length;
    return repeatCount === 0 ? anchor : `${anchor}-${repeatCount}`;
  });
}

function _listHeadingAnchors(path: string): string[] {
  return _listHeadingAnchorsFromText(readFileSync(join(ROOT, path), "utf8"));
}

/** Lists the pages the README's `## Pages` table links to. */
function _listReadmePagesTablePaths(): string[] {
  const readme = readFileSync(join(ROOT, README_PATH), "utf8");
  const section = readme.split(/^## /m).find((part) => {
    return part.startsWith("Pages\n");
  });
  return _listMarkdownLinks({ source: README_PATH, text: section ?? "" }).map(
    (link) => {
      return link.path;
    },
  );
}

const RULE_PAGE_LINKS: PageLink[] = _listRulePageLinks();
const DOCUMENT_LINKS: PageLink[] = _listRulePageDocumentLinks();
const ANCHORED_LINKS: PageLink[] = [...RULE_PAGE_LINKS, ...DOCUMENT_LINKS]
  .filter((link) => {
    return link.anchor !== undefined && existsSync(join(ROOT, link.path));
  })
  .map((link) => {
    return { ...link, target: `${link.path}#${link.anchor ?? ""}` };
  });
const DOCUMENTED_RULES = _listRuleMetas()
  .filter((meta) => {
    return meta.docs?.url !== undefined;
  })
  .map((meta) => {
    return { rule: meta.rule, url: meta.docs?.url ?? "" };
  });
const PAGE_FILES = _listRulePageFiles()
  .filter((path) => {
    return path !== README_PATH;
  })
  .map((path) => {
    return { path };
  });
const PAGES_TABLE_PATHS: ReadonlySet<string> = new Set(
  _listReadmePagesTablePaths(),
);

it("finds at least ten rule page links in rule metadata", () => {
  expect(RULE_PAGE_LINKS.length).toBeGreaterThanOrEqual(10);
});

it("finds at least ten links between rule pages", () => {
  expect(DOCUMENT_LINKS.length).toBeGreaterThanOrEqual(10);
});

it("finds at least one anchored rule page link", () => {
  expect(ANCHORED_LINKS.length).toBeGreaterThanOrEqual(1);
});

it("lists heading anchors outside code fences, suffixing repeats", () => {
  const text = [
    "# Rule page",
    "```sh",
    "# not a heading",
    "```",
    "## Examples",
    "~~~md",
    "## Fenced",
    "~~~",
    "## Examples",
  ].join("\n");
  expect(_listHeadingAnchorsFromText(text)).toEqual([
    "rule-page",
    "examples",
    "examples-1",
  ]);
});

it.each(DOCUMENTED_RULES)(
  "documentation URL of $rule starts with the GitHub blob prefix",
  ({ url }) => {
    expect(url.startsWith(GITHUB_BLOB_PREFIX), url).toBe(true);
  },
);

it.each(RULE_PAGE_LINKS)("rule page named by $source exists: $path", (link) => {
  expect(existsSync(join(ROOT, link.path)), link.path).toBe(true);
});

it.each(DOCUMENT_LINKS)(
  "link in $source points to an existing page: $path",
  (link) => {
    expect(existsSync(join(ROOT, link.path)), link.path).toBe(true);
  },
);

it.each(ANCHORED_LINKS)(
  "anchor from $source names a heading: $target",
  (link) => {
    expect(_listHeadingAnchors(link.path)).toContain(link.anchor);
  },
);

it.each(PAGE_FILES)("README Pages table lists $path", ({ path }) => {
  expect(PAGES_TABLE_PATHS.has(path), path).toBe(true);
});
