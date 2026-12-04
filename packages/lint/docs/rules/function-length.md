# Function length

`avandar/function-length` (avlint-common-006) reports a function longer than
45 counted lines. Blank lines and comment-only lines do not count. It wraps
ESLint's `max-lines-per-function` with fixed options, so function
declarations, function expressions, arrow functions, methods and immediately
invoked functions are all measured, and each long function is reported once
at its start with no fix.

```text
avlint-common-006: Keep each function at 45 lines or fewer, not counting
blank and comment lines. Function 'buildReport' has 62 lines. Split it into
helpers that each do one step. See packages/lint/docs/rules/function-length.md.
```

## Examples

```ts
// Reported: one function reads rows, validates them and formats a report
export function buildReport(rows: readonly Row[]): string {
  // ...62 counted lines of parsing, checks and string building
}

// Expected: each step is a helper of its own
export function buildReport(rows: readonly Row[]): string {
  const parsedRows = _parseRows(rows);
  const problems = _findProblems(parsedRows);
  return _formatReport(parsedRows, problems);
}
```

## Repair

- **Extract steps.** When the function does several things in sequence, move
  each step into a `_`-prefixed module-private helper declared with
  `function`, and keep the original as the short sequence of calls.
- **Extract a branch.** When one long `switch` case or `if` branch dominates,
  move that branch into a helper named for the case it handles.
- **Extract data.** When the length comes from a long literal, such as a
  lookup table or a list of options, move the literal into a module-level
  constant.
- **Split a component.** When a React component is long because of its JSX,
  move a self-contained part of the tree into its own component, in its own
  file (see [one-component-per-file](one-component-per-file.md)).

Choose the branch that leaves each helper with one job a name can describe.
Do not split a function at an arbitrary line just to fit the limit.

## Not reported

- Blank lines and lines that hold only a comment.
- A callback passed directly to a test-framework call: `describe`, `suite`,
  `context`, `it`, `test`, `bench`, `beforeEach`, `afterEach`, `beforeAll`
  and `afterAll`.
- The same calls through a modifier chain, a call chain or a tagged template,
  such as `describe.each(rows)(...)`, ``it.each`...`(...)``,
  `describe.skip(...)`, `test.describe.serial(...)` and Playwright's
  `test.step(...)`, `test.beforeAll(...)` and `test.afterEach(...)`. The
  modifiers recognized are `each`, `only`, `skip`, `todo`, `concurrent`,
  `sequential`, `serial`, `parallel`, `fails`, `runIf`, `skipIf`, `for`,
  `describe`, `step`, `fixme`, `extend` and the four hook names.

Only the callback itself is exempt. A long helper declared inside a test
callback, or a long callback passed to anything else (`items.map(...)`,
`context.route(...)`), is still reported.

## Reasoned disables

A reasoned disable is rarely right. One fits a function whose steps cannot be
separated without passing most of its local state to every helper, such as a
generated parser table or a tight numeric kernel measured to be faster inline.
Put the reason on the line before the function:

```ts
// oxlint-disable-next-line avandar/function-length -- Generated parser table
export function parseToken(input: string): Token {
```

When the reason does not fit on one line, use the two-line block form:

```ts
/* oxlint-disable-next-line avandar/function-length --
   Hot path measured faster inline in the CSV benchmark */
export function scanCells(input: string): Cell[] {
```
