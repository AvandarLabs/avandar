# File length

File length (avlint-common-007) is enforced by two built-in rules, configured
for every `.js`, `.jsx`, `.ts` and `.tsx` file in the root `.oxlintrc.json`:

| Rule | Printed code | Limit |
| --- | --- | --- |
| `max-lines` | `eslint(max-lines)` | 400 lines, the soft limit |
| `eslint-js/max-lines` | `eslint-js(max-lines)` | 500 lines, the hard limit |

Both count every line, blank and comment lines included. A file over 400
lines gets the first diagnostic. A file over 500 lines gets both. Neither
offers a fix.

```text
src/views/ReportView.tsx:401:1: error eslint(max-lines): File has too many
lines (401). help: Maximum allowed is 400.
```

The hard limit is a separate rule from a separate plugin on purpose. A
disable names one rule, so disabling the soft `max-lines` limit for a file
does not hide the 500-line limit: that file still fails at 501 lines.

## Examples

```text
Reported: one 430-line module holding a hook, its reducer and three helpers

  useReportState.ts           430 lines

Expected: each part in a file of its own

  useReportState.ts           120 lines
  reportStateReducer.ts       180 lines
  reportStateSelectors.ts      90 lines
```

## Repair

- **Split by responsibility.** Move each exported function, hook or
  component with its private helpers into its own file, named after its main
  export.
- **Move types out.** Move a large block of type declarations into a
  sibling `*.types.ts` file.
- **Move data out.** Move a long constant, fixture or lookup table into a
  sibling `*.constants.ts` or `*.fixtures.ts` file.
- **Split tests.** Split a long test file by the behavior each `describe`
  covers, and move shared setup into a fixtures file.

Choose the split that gives each new file one reason to change.

## Not reported

- Files the root configuration ignores, including every `*.gen.*` file,
  `dist` output, compiled Lingui catalogs (`**/locales/**/messages.ts`) and
  `shared/types/database.types.ts`.
- File types outside the `**/*.{js,jsx,ts,tsx}` override.

## Reasoned disables

A reasoned disable of the soft limit fits a file that is long because its
content is one indivisible unit, such as a hand-maintained data table.
Disable the rule for the whole file, at its top:

```ts
/* oxlint-disable max-lines -- One lookup table that tooling reads whole */
```

When the reason does not fit on one line, continue it on the next line of the
block comment:

```ts
/* oxlint-disable max-lines --
   Hand-maintained country table that the importer reads as one unit */
```

Disabling `eslint-js/max-lines` needs the same kind of reason, and should be
rarer still: a file past 500 lines almost always splits.
