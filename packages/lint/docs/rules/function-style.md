# Function style

Function style (avlint-ts-023) is enforced by the built-in `func-style` rule,
printed as `eslint(func-style)`, configured as
`["error", "declaration", { "allowArrowFunctions": true }]`. It reports a
variable declaration initialized with a `function` expression, named or
anonymous, generators included. Function declarations and arrow functions are
allowed. It offers no fix.

```text
src/lib/formatDate.ts:1:14: error eslint(func-style): Expected a function
declaration. help: Enforce the consistent use of either `function`
declarations or expressions assigned to variables
```

The related `avandar/top-level-function-declarations` rule (avlint-ts-006)
rewrites a private top-level `const` function into a declaration when scope
analysis proves the rewrite is safe. A shape that rule can fix, such as
`const _run = function () {...}; _run();` in a module, gets both
diagnostics, one from each rule, and `oxlint --fix` clears both, since the
declaration it writes also satisfies `func-style`. `func-style` alone covers
the shapes that rule leaves alone, such as exported, typed and named function
expressions.

## Examples

```ts
// Reported
export const formatDate = function (date: Date): string {
  return date.toISOString();
};

// Expected
export function formatDate(date: Date): string {
  return date.toISOString();
}
```

## Repair

- **Declare the function.** Turn `const name = function (...) {...}` into
  `function name(...) {...}`. This is the usual repair, and the expected form
  for module-level helpers and exported functions.
- **Use an arrow.** When the binding carries a function type annotation, such
  as `const onSave: SaveHandler = function () {...}`, or the value is chosen
  at runtime, write an arrow so the annotation or the expression stays:
  `const onSave: SaveHandler = () => {...}`.
- **Declare a generator.** A generator has no arrow form, so
  `const walk = function* () {...}` becomes `function* walk() {...}`.
- **Declare a `this` parameter.** A function expression kept for its own
  `this` becomes a declaration with an explicit `this` parameter:
  `function onToggle(this: HTMLElement): void {...}`.

## Not reported

- Arrow functions assigned to variables.
- Function expressions that do not initialize a variable declaration:
  callbacks (`items.map(function (item) {...})`), object properties, default
  parameter values and assignments to an existing variable
  (`handler = function () {...}`).
- Function declarations.

## Reasoned disables

A reasoned disable is rarely right, since every reported shape has a
declaration or arrow equivalent. One fits a function expression whose own
name must differ from its binding because a library or tool reads that name:

```ts
// oxlint-disable-next-line func-style -- Library reads the function name
const onReady = function readyCallback(): void {
```

A reason can continue on the next line of a `/* */` directive.
