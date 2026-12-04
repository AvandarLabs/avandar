# Object type style

`avandar/object-type-style` (avlint-ts-024) reports an `interface`
declaration, so object types are declared with `type`. It skips the
interfaces that only an interface can express, listed below. It reports each
interface once, at its declaration, with no fix.

```text
avlint-ts-024: Declare object types with `type`, not `interface`. This
interface is not ambient, uses no polymorphic `this` type and no class in this
file implements it. Rewrite it as a type alias, or keep it with a reasoned
disable when it must merge with another declaration. See
packages/lint/docs/rules/object-type-style.md.
```

## Examples

```ts
// Reported
export interface Person extends Entity {
  name: string;
}

// Expected
export type Person = Entity & {
  name: string;
};
```

## Repair

- **Rewrite as a type alias.** `interface Point { x: number }` becomes
  `type Point = { x: number }`. This is the usual repair.
- **Turn `extends` into an intersection.** `interface B extends A { ... }`
  becomes `type B = A & { ... }`. When a member of `B` narrows a member of
  `A`, use `Omit<A, "member"> & { ... }` so the intersection does not
  collapse that member to `never`.
- **Move an augmentation into an ambient block.** When the interface exists
  to merge with a declaration from another module or the global scope, put it
  inside `declare module "x" { ... }` or `declare global { ... }`, where the
  rule does not report it.
- **Keep it with a reasoned disable.** When the interface must merge with
  another declaration outside an ambient block, such as an empty registry
  interface that consumers augment, keep it and give the disable a reason.

## Not reported

- Interfaces in declaration files: `.d.ts`, `.d.mts` and `.d.cts`.
- Interfaces inside a `declare global`, `declare module` or
  `declare namespace` block, at any depth.
- Interfaces that use the polymorphic `this` type anywhere in their
  declaration, including inside a member's function type
  (`map(fn: (value: this) => void): this`). A type literal cannot use `this`.
- Interfaces that a class or class expression in the same file names in its
  `implements` clause. The rule matches the rightmost name of each entry, so
  `implements Store`, `implements Contracts.Store` and
  `implements Box<number>` all keep the interface they name.
- JavaScript files, which cannot declare an interface.

## Reasoned disables

A reasoned disable is right for an interface that relies on declaration
merging, or on interface-only behavior the rule cannot detect, such as an
interface that other interfaces extend to use the polymorphic `this` type:

```ts
// oxlint-disable-next-line avandar/object-type-style -- Merged declaration
export interface Registry {}
```

When the reason does not fit on one line, use the two-line block form. When
one comment disables several rules, list them before the ` -- `:

```ts
/* oxlint-disable-next-line typescript/no-empty-object-type,
   avandar/object-type-style --
   Empty interface consumers augment by declaration merging */
export interface Register {}
```

The codebase carries two such disables:
`packages/shared/clients/src/Register.types.ts` (the empty `Register`
interface consumers augment) and `packages/shared/modules/src/Mixin.types.ts`
(`MixinTypeLambda`, whose extending interfaces use the polymorphic `this`
type).
