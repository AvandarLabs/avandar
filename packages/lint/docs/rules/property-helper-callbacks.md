# Property helper callbacks

`avandar/property-helper-callbacks` (avlint-ts-012) reports an array method's
inline callback that only reads a property, or only compares the item or one
of its properties, when a helper from `@avandar/utils` says the same thing.

A named helper says what the callback checks and helps avoid visual noise.
`versions.some(valGt(0))` reads as one phrase, while the inline form makes the
reader check the parameter, the braces and the return to learn the same thing.

```text
avlint-ts-012: Use a named helper for a callback that only reads or compares a
value. This callback does the same as `valGt(0)`. Write `.some(valGt(0))` with
the helper from `@avandar/utils`. See
packages/lint/docs/rules/property-helper-callbacks.md.
```

## Examples

```ts
// Reported
versions.some((version) => {
  return version > 0;
});
rows.map(({ id }) => {
  return id;
});
rows.filter((row) => {
  return row.status === "open";
});

// Expected
versions.some(valGt(0));
rows.map(prop("id"));
rows.filter(propEq("status", "open"));
```

| Callback returns | Methods | Helper |
| --- | --- | --- |
| `row.key` | `map`, `flatMap` | `prop` |
| `row === v`, `row !== v` | `filter`, `find`, `findIndex`, `findLast`, `findLastIndex`, `some`, `every` | `valEq`, `valNotEq` |
| `row.key === v`, `row.key !== v` | the same seven | `propEq`, `propNotEq` |
| `row > v`, `>=`, `<`, `<=` | the same seven | `valGt`, `valGte`, `valLt`, `valLte` |
| `row.key > v` or `row.a.b > v`, `>=`, `<`, `<=` | the same seven | `propGt`, `propGte`, `propLt`, `propLte` |

The operands may come in either order. `v` is a number, string, bigint or
boolean literal, or a name that keeps one value: an import, or a variable or
parameter that is never reassigned. The callback is an anonymous arrow or
function with one plain parameter, or a destructured one with a single
property.

## Option

```json
{ "canImportUtils": true }
```

`canImportUtils` says that the files the rule applies to can load
`@avandar/utils`. The root configuration sets it for TypeScript files, except
in packages that `@avandar/utils` or its siblings must not depend on, and in
code that plain Node or a Vite config loads.

Without the option, and in JavaScript files, the rule checks only `map` and
`filter` with an ordinary function on a nonempty literal array, in a file that
already imports `@avandar/utils` at run time. Every row must be a plain object
of primitive constants that owns the key, and the comparison must be `===` with
a non-null constant.

## Repair

`--fix` replaces the callback and imports the helper. It reuses a helper the
file already imports, adds the name to a named `@avandar/utils` import, or adds
a new import. When a file needs an import edit, all its replacements travel
with it as one edit. Oxlint applies that edit once and prints the file's other
reports once more, so run it again to see a clean result.

These reports have no automatic fix:

- **The callback contains a comment.** No edit can tell what the comment
  explains. Move it above the call, then use the helper.
- **The comparison uses an imported name.** An ES module import can be a live
  binding (`export let`), which a single-file rule cannot distinguish from a
  constant. Confirm the export never changes, then use the helper, or disable
  the rule if it can change.
- **The path is dotted.** A dotted helper throws on a missing key where inline
  code compares `undefined`, and TypeScript catches missing index-signature
  keys only under `noUncheckedIndexedAccess` and non-`any` types. Confirm every
  key on the path exists, then use the helper, or disable the rule if a key can
  be absent.
- **The helper's name is taken in the file**, by a local binding or by an
  import used only as a type. The new name for one of the two is a choice.
  Rename the local binding, or import the helper under an alias.
- **The file is a script, without imports or exports.** An import would turn it
  into a module. Add the import by hand if the file should be one.

Sometimes the helper does not type-check where the callback did, for example on
an array typed as a union of array types, or on a generic type's optional key.
A lint rule for one file cannot see types. Keep the callback, and say why:

```ts
/* oxlint-disable-next-line avandar/property-helper-callbacks --
   `prop` cannot type a union of array types. */
items.map(({ id }) => {
  return id;
});
```

## Not reported

| Callback | Why it stays inline |
| --- | --- |
| Compares with a call, a member read or another expression | The helper would evaluate it once, not once per item |
| Compares with a variable that may not have its value yet: one declared later, one declared in another clause of the same `switch`, or one a hoisted function reads before its declaration runs | The helper would read it before it has a value |
| `row.key` as a true or false test, as in `filter((row) => row.key)` | `prop` returns the value and loses the narrowing. Use `propIsDefined` or `propPasses` where one fits |
| Reads or compares `.length` | It reads better inline |
| Reads `row.a.b`, or compares it with `===` or `!==` | A dotted path throws when a key is missing, while inline code gives `undefined`. Ordering is reported without an automatic fix so the author confirms every key exists |
| Compares with `null` or `undefined` | `isDefined`, `isNonNullish` and `propIsDefined` narrow the type |
| Has a type annotation, a type parameter, a default value, a name or `async` | The helper would drop it |
| Uses `?.` or `!` | No helper does the same |
| Runs in a browser page, through `evaluate`, `addInitScript` and similar calls | The imported helper does not exist in the page |
| Runs in a `vi.mock`, `vi.doMock` or `vi.hoisted` factory, or in a function declaration of the file that a `vi.mock` or `vi.hoisted` factory refers to | The factory can run before the imports |

The rule finds page code that is written inline, or as a function named in the
same file. It cannot see that another file sends an exported function into a
page. Keep callbacks inline in such a function, with a disable comment.

## Coverage

The native proof records `literal-property-map` and
`literal-property-equality` independently, using distinct diagnostic seed
spans, under the repository's own configuration. With `canImportUtils`, both
are proven in any TypeScript file. Without it, and in JavaScript, each needs
its helper imported already, because seeds add no imports or module markers.
`unsupported-shapes` always remains fallback, and includes every other shape
the option adds.
