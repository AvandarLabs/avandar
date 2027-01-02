# No stateless createModule

`avandar/no-stateless-create-module` (avlint-ts-036) reports a directly
initialized `const` calling the named `createModule` import from
`@avandar/modules` (including renamed imports) when it can prove that the
builder supplies only functions or primitive constants, and the file only
uses declared members or exports the module. The builder must have no
parameters, no state keys, no mixin chain and no unproved captures.

## Examples

```ts
// Reported
export const MathOps = createModule("MathOps", {
  builder: () => ({
    twice: (value: number) => value * 2,
    factor: 2,
  }),
});

// Expected
export const MathOps = Object.freeze({
  twice: (value: number) => value * 2,
  factor: 2,
});
```

A builder can also return methods or reference locally proven functions and
constant aliases.

## Repair

For a stateless builder, use a plain object with the same member names and
implementations. Move any primitive aliases and pure helpers out of the builder
while preserving their lexical bindings and initialization order. Use
`Object.freeze` or the appropriate readonly type if callers rely on runtime
immutability or the existing type contract.

Before replacing an exported module, inspect consumers for the generated
`getModuleName`, `getState`, `setState`, `set` and `mixin` methods and any
module-derived types. Update those consumers only if their behavior can be
preserved. A plain object does not have the generated API. Even with empty
state, `createModule` supplies frozen objects and rebuilds layers on setters
and mixins. Local uses alone cannot prove that other files do not depend on
those behaviors, so this rule leaves the change manual.

## Exclusions

The rule requires an inline synchronous zero-parameter builder returning a
nonempty plain object with unique static member names. It permits a direct
return after simple immutable declarations of functions and primitive
constants. It follows aliases and same-file helper calls transitively through
nested function bodies, allowing method parameters and invocation-local
values. Mutable outer bindings, object or array state outside an invocation,
factory results, opaque imports, cycles, unknown calls, reflective access,
writes through captures and unsupported syntax remain for review.

A builder containing or closing over a query cache is stateful even if its
options omit `state`. Preserve such a module and its lifecycle. The rule also
leaves generated API consumers, computed or unknown members, module values
passed on as objects, mixins, nonempty state and other options for review.

## Reasoned disables

If a module intentionally participates in a generated API contract that is
used elsewhere, explain that specific consumer on a line disable.

```ts
// oxlint-disable-next-line avandar/no-stateless-create-module -- Registry reads getModuleName on this export
export const MathOps = createModule("MathOps", {
  builder: () => ({ twice: (value: number) => value * 2 }),
});
```
