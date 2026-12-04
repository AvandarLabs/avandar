# Identifier names

`avandar/identifier-names` (avlint-common-008) reports a binding named exactly
`next`, `prev`, `val`, `n` or `matrix`. These names say where a value sits or
what shape it has, not what it holds. The rule reports each binding once, at
its declaration, with no fix.

```text
avlint-common-008: Name each binding for the value it holds. `next` is a
vague name. Rename it with a noun that says what it holds, such as nextPage
or rowCount. See packages/lint/docs/rules/identifier-names.md.
```

## Examples

```ts
// Reported
const next = pages[index + 1];
const n = rows.length;
items.reduce((prev, item) => prev + item.price, 0);

// Expected
const nextPage = pages[index + 1];
const rowCount = rows.length;
items.reduce((total, item) => total + item.price, 0);
```

## Repair

- **Name the value.** Pick a noun for what the binding holds: `nextPage`,
  `previousRow`, `rowCount`, `cellValue`, `distanceGrid`. This is the usual
  repair.
- **Alias an import or a destructured key.** When the name comes from
  another module or an object key, keep the key and rename only the local
  binding: `import { next as nextStep } from "x"` or
  `const { next: nextCursor } = page`. Neither form is reported.
- **Keep a public name.** When an exported name must stay `next`, declare the
  binding under a descriptive name and export it under the short one:
  `export { nextPage as next }`. Export names are not bindings.

Renaming a binding never changes an object key, a type member or an export
name, so the repair does not break callers.

## What counts as a binding

Reported:

- variables, including each name a destructuring, rest or default pattern
  binds, and `for...of` and `for...in` variables;
- function and class names, for declarations and named expressions;
- parameters, including destructured, rest and default parameters, and
  plain constructor parameters;
- catch parameters;
- import local names, from named, default and namespace imports;
- TypeScript type parameters, type aliases, interfaces, enums and namespaces;
- parameters of function types, call signatures and method signatures, such
  as `next` in `type Pager = { prev(next: Page): void }`.

Not reported:

- object keys and class members (`{ next: 1 }`, `class Pager { next() {} }`);
- type members (`type Page = { next: number }`);
- member access (`iterator.next()`, `page.prev = 1`);
- JSX attribute names (`<Pager next={1} />`);
- enum members, which are read as keys (`Direction.next`);
- TypeScript constructor parameter properties (`constructor(private prev:
  number)`), which also declare a class property;
- labels and export names (`export { nextPage as next }`);
- references to a binding declared elsewhere, such as a global `n`.

## Reasoned disables

A reasoned disable is rarely right, because a local binding can always be
renamed without changing anything outside the file. One fits code that
transcribes published notation where the short name is the meaning, such as a
matrix-math type or a formula that uses `n` for its sample size:

```ts
// oxlint-disable-next-line avandar/identifier-names -- Matrix math notation
type matrix = number[][];
```

When the reason does not fit on one line, use the two-line block form:

```ts
/* oxlint-disable-next-line avandar/identifier-names --
   Mirrors the sample-size symbol in the published variance formula */
const n = samples.length;
```
