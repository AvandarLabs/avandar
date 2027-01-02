# No tautological test

`avandar/no-tautological-test` (avlint-common-010) reports a matcher in a
Vitest test when its result is predetermined by primitive values. The separate
[test-assertions](test-assertions.md) rule detects tests without assertions.

## Examples

```ts
// Reported: the assertion cannot fail
it("reads the flag", () => {
  expect(true).toBe(true);
});

// Expected: a change in behavior can fail the assertion
it("reads the flag", () => {
  expect(readFlag()).toBe(true);
});
```

## Repair

Assert the result, side effect or error the test is meant to prove. If the
assertion compares a constant to itself, replace one side with the observed
result and retain the expected value. Delete a test that has no meaningful
behavior to assert. No automatic fix can determine the intended behavior.

## Not reported

The rule checks equal primitive literals with `toBe`, `toEqual` and
`toStrictEqual`, a read-only primitive `const` compared to itself with `toBe`,
and literal `true` or `false` with the corresponding truthiness matcher. It
leaves computed values, property reads, nested callbacks, `.not`, other test
runners and assertions outside an immediate Vitest test callback for review.

## Reasoned disables

A reasoned disable may be appropriate for an unusual assertion whose purpose
cannot be expressed as an observable behavior. Explain that purpose directly:

```ts
it("demonstrates a matcher contract", () => {
  // oxlint-disable-next-line avandar/no-tautological-test -- Documents literal matcher behavior
  expect(true).toBe(true);
});
```
