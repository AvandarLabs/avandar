# Guided comment fallback

| ID | Capability | Engine applicability |
| --- | --- | --- |
| avlint-common-003 | `comment-em-dashes` | TS/JS and CSS |
| avlint-common-004 | `comment-width` | TS/JS standalone comment lines |
| avlint-common-004 | `ignored-comment-width` | Fallback for lines skipped by configured max-len exceptions |
| avlint-common-005 | `local-public-exports` | TS/JS |
| avlint-common-005 | `dynamic-public-members` | Fallback for local members with dynamic names or owners |
| avlint-common-005 | `external-public-contracts` | Fallback when the public declaration is outside local ES export syntax |
| avlint-ts-018 | `detached-main-export-headers` | TS/JS |
| avlint-ts-019 | `static-exported-keys` | TS |
| avlint-ts-019 | `opaque-key-owners` | Fallback for dynamic keys and opaque contracts |

### avlint-common-003: Comment punctuation

Flag U+2014 inside an actual comment. Use a period, colon or hyphen as the
sentence requires. Preserve literals and verbatim legal material.

### avlint-common-004: Comment width

Keep comment and docstring lines within 80 columns. Check the actual comment
boundaries before proposing a wrap. Preserve meaningful whitespace, tags,
URLs and code examples. The CSS comment-shape convention is separate.

### avlint-common-005: Public declarations have documentation

Use the language's documentation form on public interfaces, constants,
objects, functions, classes and methods. Check the owning declaration when
a local binding is re-exported or an interface already documents a method.
Leave documentation quality in the regular comments pass.

### avlint-ts-018: File headers and main exports

<a id="file-level-comments"></a>

- Do not use file-level comments in a file that has a main export. A file-level
  comment is a detached block comment describing the file as a whole rather than
  a specific member; it counts whether it sits at the very top of the file or
  just below the import block (a common miss: a header that moved down after
  imports were added). Document members directly instead: every exported member
  gets its own JSDoc, and the main export (the member the file is named after)
  must always carry its own block comment. Fold any whole-file purpose or design
  context into the main export's JSDoc. IDE intellisense surfaces member
  comments, not detached headers, so a file-level block leaves the real API
  undocumented in the editor.

  Detecting it: a detached block comment is one whose closing `*/` is followed
  by a blank line (a member docstring sits directly above its declaration with
  no blank line). In a file with a main export, flag any such block above the
  code.

- Exception: a file with no main export may keep a file-level comment describing
  the whole file. "Main export" means the export whose name matches the file
  name. Test files have none, so a header describing the suite is expected and
  correct; the same applies to same-kind collections with no single primary
  export (`*.types.ts`, `*.constants.ts`, a group of sibling helpers). Do not
  flag file-level comments in those files.

  This is bad:

  ```ts
  /**
   * Discovery query helpers shared by client and server validators.
   */

  export const MAX_QUERY_CHARS = 2000;

  export function isReadOnlyDiscoveryQuery(query: string): boolean {}
  ```

  This is good:

  ```ts
  /** Maximum length accepted for generated discovery queries. */
  export const MAX_QUERY_CHARS = 2000;

  /**
   * Validates a generated discovery query before local execution, so the
   * client and server share one read-only check. Returns whether the query is
   * read-only.
   */
  export function isReadOnlyDiscoveryQuery(query: string): boolean {}
  ```

### avlint-ts-019: Exported object keys have documentation

Document the keys exposed by exported TypeScript objects. A matching
documented member in the owning type covers the key. For dynamic names or
opaque types, inspect how the public entry point exposes the key and where
the caller can find its contract. Use the exact key rather than a file-level
description. The safe documentation move under avlint-ts-009 is separate.
