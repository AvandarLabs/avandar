# Name large inline object types

`avandar/name-large-inline-object-type` (avlint-ts-029) reports an object
type with five or more properties written inline in code instead of in a
named type. A named type keeps a long signature readable. Oxlint can fix
some function signatures with `--fix`. The same diagnostic guides manual
repair for the remaining cases.

```text
avlint-ts-029: Name object types that have five or more properties. This
inline object type has 5 properties. Extract it into a named type alias, such
as `Props` for a component's props or `<Function>Options` for an options
object. See packages/lint/docs/rules/name-large-inline-object-type.md.
```

## What `--fix` extracts

When an ordinary function has one large direct parameter or return
annotation, Oxlint can move the literal into a private type alias immediately
above the function. It uses `<Function>Options` for a parameter and
`<Function>Result` for a return. A single `Readonly<…>` wrapper stays in
the signature.

Before `oxlint --fix`:

```ts
export function save(options: Readonly<{
  name: string;
  age: number;
  email: string;
  isAdmin: boolean;
  isActive: boolean;
}>): void {}
```

After `oxlint --fix`:

```ts
type SaveOptions = {
  name: string;
  age: number;
  email: string;
  isAdmin: boolean;
  isActive: boolean;
};

export function save(options: Readonly<SaveOptions>): void {}
```

The fixer requires a top-level, non-generic, non-overloaded function
declaration with a lowercase initial in a TypeScript module outside TSX.
It accepts direct identifier and destructured object parameters, and direct
return annotations. The literal must contain only non-computed properties
with primitive types or supported primitive literal, union, and array types.
These types resolve the same way at module scope. An existing binding or
reference to the proposed alias, a competing extraction in the signature,
or a comment or directive with ambiguous attachment blocks the edit. Plain
JSDoc immediately above the declaration stays with the function.

## Examples that still need manual repair

```tsx
export function PersonCard(props: {
  name: string;
  email: string;
  age: number;
  isAdmin: boolean;
  isActive: boolean;
}) {
  return <p>{props.name}</p>;
}
```

The diagnostic guides you to `type Props`. The ordinary function fixer
leaves component props for the separate props convention.

```ts
export function save<T>(options: {
  value: T;
  label: string;
  rank: number;
  isActive: boolean;
  isPublic: boolean;
}): void {}
```

The literal uses the function's type parameter `T`. An alias at module
scope needs its own type parameter and the signature must pass `T` to it.
The fixer also leaves literals that use a value-dependent type like
`typeof parameter` or an `infer` binding.

```ts
export const person: {
  name: string;
  email: string;
  age: number;
  isAdmin: boolean;
  isActive: boolean;
} = { name: "Ada", email: "ada@example.com", age: 36, isAdmin: false, isActive: true };
```

A variable annotation needs a name based on what the value represents.
Choose an existing type or extract one such as `Person`.

## Repair

- **Extract a type alias beside the function.** Name it after what it holds:
  `<Function>Options` for an options object, `<Function>Result` for a return
  shape. Keep `Readonly<...>` on the parameter, not on the alias.
- **Name a component's props `Props`.** A component's props are always their
  own `type Props`, whatever their size.
- **Reuse an existing type.** When the shape already exists, or a model
  namespace exports it, annotate with that type instead of a new alias.

## What is reported

An object type literal with five or more property or method signatures that
sits in code: a parameter, a return type, a variable, an assertion or
`satisfies`, a type argument, or a function's type parameter constraint,
including inside `Readonly<...>`, unions, arrays and function type
annotations. Index signatures do not count toward the five.

## Not reported

- A literal inside a type alias or interface, at any depth. It is already
  part of a named type.
- A literal nested in a larger inline literal that is reported. Naming the
  outer one names both.
- Ambient code: `declare` variables and functions, declaration files, and
  `declare module`, `declare global` or `declare namespace` blocks.

A reasoned disable is rarely right. The exception the convention allows is a
props type, which is named `Props` anyway.
