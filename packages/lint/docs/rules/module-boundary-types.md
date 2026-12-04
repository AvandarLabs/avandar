# Module boundary types

Explicit module-boundary types (avlint-ts-030) are enforced by the built-in
`typescript/explicit-module-boundary-types` rule, printed as
`typescript(explicit-module-boundary-types)`. It reports an exported function
or method whose return type is not written, whose parameter has no type, or
whose parameter is typed `any`. It offers no fix.

```text
src/lib/formatDate.ts:1:17: error typescript(explicit-module-boundary-types):
Missing return type on function help: Define an explicit return type for the
function.
```

## Examples

```ts
// Reported
export function formatDate(date: Date) {
  return date.toISOString();
}

// Expected
export function formatDate(date: Date): string {
  return date.toISOString();
}
```

## Repair

- **Write the return type.** Add the type the function is meant to return,
  not the type inference happens to produce, so a change in the body that
  alters it fails at the function instead of at its callers. This is the
  usual repair. React components return `React.JSX.Element`, or
  `React.JSX.Element | null` when they can render nothing.
- **Type the parameter.** Give each parameter a type. When a parameter is
  typed `any`, replace it as described in [explicit-any](explicit-any.md).
- **Stop exporting it.** When nothing outside the module uses the function,
  remove the `export`. A module-private function is not a boundary.

## Not reported

- Functions and methods that are not exported from the module.
- JavaScript files. The root configuration turns the rule off for
  `**/*.js`, which has no type annotations.

## Reasoned disables

A reasoned disable fits an exported value whose type is clearer inferred than
written, such as test fixtures built from `as const` payloads, where the
written type would repeat the whole literal. Disable it for the file when
every export in the file shares the reason:

```ts
/* oxlint-disable typescript/explicit-module-boundary-types --
   Test JSON fixtures infer return types from `as const` payloads */
```

For a single function, disable the next line:

```ts
// oxlint-disable-next-line typescript/explicit-module-boundary-types -- Fixture
export function buildRows() {
```

`avandar/require-disable-reason` lists this rule in its `ruleNames` option,
so a disable without a reason is reported.
