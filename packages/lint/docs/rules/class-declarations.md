# Class declarations

`avandar/class-declarations` (avlint-ts-041) reports every class declaration
and class expression, except the kinds below that have a real constraint.
Code in this repo models behavior with functions and plain objects, so a
class stays only with an encoded exception or a reasoned disable. It reports
each class once, at the class, with no fix.

```text
avlint-ts-041: Use functions and plain objects instead of classes. This class
neither extends an Error nor a class imported from a third-party package.
Rewrite it with functions and plain objects, or keep it with a reasoned
disable when a real constraint needs a class. See
packages/lint/docs/rules/class-declarations.md.
```

## Examples

```ts
// Reported
export class Counter {
  #count = 0;

  increment(): number {
    this.#count += 1;
    return this.#count;
  }
}

// Expected
export function createCounter(): Counter {
  let count = 0;
  return {
    increment: () => {
      count += 1;
      return count;
    },
  };
}
```

## Repair

- **Write functions over plain data.** When the class only groups functions
  that read their arguments, export the functions and pass the data in. This
  is the usual repair.
- **Write a `create*` factory.** When the class holds private state, return a
  plain object from a `create{Type}` function, with the state in its closure.
- **Extend `Error`.** When the class represents a failure, extend `Error` or
  another `*Error` class; it is then not reported (and `error-class-suffix`
  checks its name).
- **Keep it with a reasoned disable.** When a real constraint needs a class
  that no encoded exception covers, keep it and name the constraint.

## Not reported

- **Error subclasses.** A class whose superclass name ends in `Error`, as an
  identifier or the property of a member expression: `extends Error`,
  `extends TypeError`, `extends AppError`, `extends errors.ValidationError`.
- **Classes extending a third-party import.** A class whose superclass is a
  binding imported from a third-party package, directly
  (`import { Component } from "react"`) or as the root of a member chain
  (`import * as React from "react"` with `extends React.Component`). The
  binding is resolved through scope, so a local variable that shadows the
  import does not count. Only `import` declarations count; `import x =
  require(...)` and `import x = Namespace.Member` do not.
- **Ambient classes.** `declare class`, classes in `.d.ts`, `.d.mts` and
  `.d.cts` files, and classes inside a `declare module`, `declare global` or
  `declare namespace` block.

Extending a global class is still reported, such as `extends Map` or
`extends HTMLElement`, as is extending a first-party class, such as a base
class from `./base` or `@avandar/utils`.

### First-party sources

An import source is third-party when it is a bare specifier that matches no
entry in the rule's `firstPartySources` option. Relative (`./`, `../`) and
absolute (`/`) sources are always first-party. Entries match by prefix:

- an entry ending in `/` matches every source that starts with it, and the
  entry without its slash: `@avandar/` matches `@avandar/utils`, and
  `scripts/` matches `scripts` and `scripts/x`;
- any other entry matches itself and its subpaths: `@ui` matches `@ui` and
  `@ui/x`, but not `@uiw/react-codemirror`.

Without the option, the entries are `@/`, `$/` and `@avandar/`. The option
replaces them rather than adding to them. The root `.oxlintrc.json` lists the
repo's path aliases and workspace scopes: `scripts/`, `seed/`, `$/`, `@/`,
`@sbfn`, `@etl`, `@clients`, `@logger`, `@models`, `@modules`, `@utils`,
`@ui`, `@hooks`, `@query-hooks`, `@browser-utils`, `@plugin-manifest`,
`@plugin-sdk`, `@plugin-ui`, `@product-assets`, `@ava-cli`,
`@fanout-server`, `@pipeline-server`, `@pipelines`, `@avandar/` and
`virtual:ava-plugin-index`. When a new path alias is added to a
`tsconfig.json` or a bundler config, add it to that list too; otherwise a
class extending a class imported through it is treated as third-party and
skipped.

## Reasoned disables

A reasoned disable is right when a platform or library requires a class the
encoded exceptions do not cover, such as a custom element that must extend
the global `HTMLElement`, or when identity semantics need one, such as an
`instanceof` check another package performs:

```ts
// oxlint-disable-next-line avandar/class-declarations -- Custom element
export class ReportChart extends HTMLElement {
```

When the reason does not fit on one line, use the two-line block form:

```ts
/* oxlint-disable-next-line avandar/class-declarations --
   The worker pool checks instances with `instanceof` across modules */
export class PoolTask {
```
