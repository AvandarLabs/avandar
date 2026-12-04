# Test assertions

Tests assert something (avlint-common-010) is enforced by the built-in
`vitest/expect-expect` rule, printed as `vitest(expect-expect)`. It reports a
Vitest test whose callback calls no assertion function. The root
`.oxlintrc.json` enables the `vitest` plugin and this rule only for test
files, `**/*.{test,spec}.{js,jsx,ts,tsx,mjs}`. It offers no fix.

```text
src/lib/formatDate.test.ts:3:1: error vitest(expect-expect): Test has no
assertions help: Add assertion(s) in this Test
```

## Examples

```ts
// Reported: the test passes whatever formatDate returns
it("formats a date", () => {
  formatDate(new Date(0));
});

// Expected
it("formats the epoch as an ISO string", () => {
  expect(formatDate(new Date(0))).toBe("1970-01-01T00:00:00.000Z");
});
```

## Repair

- **Assert the behavior.** Add an `expect` on the value, side effect or
  error the test exists to prove. This is the usual repair, and the test name
  should state the same claim (see `docs/rules/testing.md`).
- **Rename the assertion helper.** When the test calls a helper that asserts
  inside it, name the helper so the rule sees an assertion: a module-private
  `_expectRowsMatch()` or `_assertValid()`, or an exported
  `expectRowsMatch()`.
- **Assert that nothing throws.** When the claim is that a call succeeds,
  write it: `expect(() => run()).not.toThrow()`, or
  `await expect(run()).resolves.toBeUndefined()`.
- **Delete the test.** When no assertion would turn it red for a behavioral
  reason, it verifies nothing; remove it.

## Not reported

- A test that calls a function whose name matches one of the configured
  `assertFunctionNames` patterns: `expect`, `expect*`, `assert*`, `_expect*`
  and `_assert*`. The match is by name, so the rule does not look inside the
  helper.
- Files that are not test files by the glob above.
- Playwright specs. The rule only treats Vitest's test functions as tests.
  A `test` imported from `@playwright/test`, or from the e2e fixture in
  `tests/e2e/fixtures/e2e.fixture`, is not one, so an e2e spec without an
  assertion is not reported. Review still checks e2e assertions.

The catalog entry also forbids closed tautologies, such as
`expect(true).toBe(true)`. This rule cannot tell a tautology from a real
assertion, so review still checks that part.

## Reasoned disables

A reasoned disable is rarely right. One fits a test that proves its claim
through the test framework itself, such as a type-level test checked by the
compiler, when no assertion call would add meaning:

```ts
// oxlint-disable-next-line vitest/expect-expect -- Compile-time type check
it("accepts a readonly row list", () => {
```

When the reason does not fit on one line, use the two-line block form:

```ts
/* oxlint-disable-next-line vitest/expect-expect --
   The type error under test is checked by `pnpm type-check`, not at runtime */
it("rejects a missing workspace id", () => {
```

`avandar/require-disable-reason` lists this rule in its `ruleNames` option,
so a disable without a reason is reported.
