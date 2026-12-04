# Explicit any

No explicit `any` (avlint-ts-025) is enforced by the built-in
`typescript/no-explicit-any` rule, printed as `typescript(no-explicit-any)`.
It reports every `any` written in a type position: annotations, type
arguments, assertions, generic constraints and function types. It offers no
fix.

```text
src/lib/parsePayload.ts:3:22: error typescript(no-explicit-any): Unexpected
`any`. Specify a different type. help: Use `unknown` instead, this will force
you to explicitly, and safely, assert the type is correct.
```

## Examples

```ts
// Reported
export function readName(payload: any): string {
  return payload.name;
}

// Expected
export function readName(payload: unknown): string {
  return isPlainObject(payload) && isString(payload.name)
    ? payload.name
    : "";
}
```

## Repair

- **Use `unknown` and narrow.** For a value whose shape is not known yet,
  such as parsed JSON or a caught error, type it `unknown` and narrow it with
  a guard or a schema parse before use. This is the usual repair.
- **Write the real type.** When the shape is known, name it, or derive it
  with `typeof`, `ReturnType`, `Parameters` or an indexed access type.
- **Add a type parameter.** When a function passes a value through without
  inspecting it, make it generic: `function first<T>(items: readonly T[]): T`.
- **Use the widest safe type.** A function type that accepts any function is
  `(...args: never[]) => unknown`. An object of unknown shape is
  `Record<string, unknown>` or the repo's `UnknownObject`.

## Not reported

- Inferred `any`, such as an untyped JavaScript import. This rule only sees
  `any` written in the source.
- `unknown` and `never`.

## Reasoned disables

A reasoned disable fits an `any` the type system needs, such as a type that
must accept every function of a given arity, where a parameter type is
contravariant and `unknown` would reject every real function, or a test
fixture that must break a type on purpose:

```ts
// oxlint-disable-next-line typescript/no-explicit-any -- Invalid on purpose
const malformedRow = { id: 1 } as any;
```

When the reason does not fit on one line, use the two-line block form:

```ts
/* oxlint-disable-next-line typescript/no-explicit-any --
   Matches every one-argument async function; parameters are contravariant */
AnyFunctionWithSignature<[any], Promise<any>>
```

`avandar/require-disable-reason` lists this rule in its `ruleNames` option,
so a disable without a reason is reported.
