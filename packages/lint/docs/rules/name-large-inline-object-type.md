# Name large inline object types

`avandar/name-large-inline-object-type` (avlint-ts-029) reports an object
type with five or more properties written inline in code instead of in a
named type. A named type keeps a long signature readable. It reports each
inline object type once, with no fix.

```text
avlint-ts-029: Name object types that have five or more properties. This
inline object type has 5 properties. Extract it into a named type alias, such
as `Props` for a component's props or `<Function>Options` for an options
object. See packages/lint/docs/rules/name-large-inline-object-type.md.
```

## Examples

```ts
// Reported
export function save(options: {
  name: string;
  age: number;
  email: string;
  isAdmin: boolean;
  isActive: boolean;
}): void {}

// Expected
type SaveOptions = {
  name: string;
  age: number;
  email: string;
  isAdmin: boolean;
  isActive: boolean;
};

export function save(options: SaveOptions): void {}
```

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
annotations. Index signatures do not count toward the four.

## Not reported

- A literal inside a type alias or interface, at any depth. It is already
  part of a named type.
- A literal nested in a larger inline literal that is reported. Naming the
  outer one names both.
- Ambient code: `declare` variables and functions, declaration files, and
  `declare module`, `declare global` or `declare namespace` blocks.

A reasoned disable is rarely right. The exception the convention allows is a
props type, which is named `Props` anyway.
