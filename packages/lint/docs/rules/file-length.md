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
src/views/ReportView.tsx:401:23: error eslint(max-lines): File has too many
lines (401). help: Maximum allowed is 400.
```

The hard limit is a separate rule from a separate plugin on purpose.
Disabling the soft `max-lines` limit for a file does not hide the 500-line
limit: that file still fails at 501 lines. The reverse does not hold. Oxlint
resolves `eslint-js/max-lines` in a disable comment to the native `max-lines`
as well, so disabling `eslint-js/max-lines` hides both limits.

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

- Files matched by `ignorePatterns` in the root `.oxlintrc.json`, such as
  generated `*.gen.*` files and build output.
- File types outside the `**/*.{js,jsx,ts,tsx}` override.

## Reasoned disables

A reasoned disable of the soft limit fits a file that is long because its
content is one indivisible unit, such as a hand-maintained data table.
Disable the rule for the whole file, at its top:

```ts
/* oxlint-disable max-lines -- One lookup table that tooling reads whole */
```

A reason can continue on the next line of a `/* */` directive.

For a file of 401 to 500 lines, disable only `max-lines`, never
`eslint-js/max-lines`, so the 500-line limit still applies. Disabling
`eslint-js/max-lines` hides both limits, so it needs the same kind of reason
and should be rarer still: a file past 500 lines almost always splits.
