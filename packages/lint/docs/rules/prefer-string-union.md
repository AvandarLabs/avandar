# Prefer string union

`avandar/prefer-string-union` (avlint-ts-027) reports an enum, `const enum`
included, whose members all have string values. String literal unions branch
exhaustively with an exhaustive `Record` or `match(...).exhaustive()`, so the
compiler lists every place a new value needs handling. It reports each enum
once, at its name, with no fix.

```text
avlint-ts-027: Use a string literal union instead of a string enum. Every
member of enum `Color` is a string. Replace it with an `as const` object and
a union type derived from it, keeping the name for both. See
packages/lint/docs/rules/prefer-string-union.md.
```

## Examples

```ts
// Reported
export enum Color {
  /** The brand color. */
  Red = "red",
  Blue = "blue",
}

// Expected
export const Color = {
  /** The brand color. */
  Red: "red",
  Blue: "blue",
} as const;

/** One of the values of `Color`. */
export type Color = (typeof Color)[keyof typeof Color];
```

## Repair

- **Keep values and names: an `as const` object plus a union type.** Give
  the object and the type the enum's name. `Color.Red` still reads the value
  and `Color` still names the type, so most uses compile unchanged. Each key
  keeps its own doc comment. This is the usual repair.
- **Use a bare union when nothing reads the values at runtime.** When code
  only annotates with the type and never reads `Color.Red`, write
  `type Color = "red" | "blue"`.
- **Use an `as const` array when code lists or validates the values.** When
  code parses, validates or offers the values, derive the type from the
  array: `type Color = (typeof COLORS)[number]`.

After the change, a type position that named one member, such as
`datasetType: Color.Red`, becomes `typeof Color.Red`. Run the type checker to
find each one.

## Not reported

- Numeric, mixed and empty enums.
- Ambient enums: a `declare enum`, or an enum in a declaration file or a
  `declare module`, `declare global` or `declare namespace` block, which
  describes code this file does not own.
