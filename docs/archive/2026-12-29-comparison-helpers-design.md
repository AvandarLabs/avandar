# Comparison helpers and wider property-helper checks

- **Status:** design approved by the owner, 2026-12-29. This written spec is
  approved by its author after a self-review, not by the owner.
- **Base:** `develop` at `20b0b776f`.
- **Delivery:** one pull request.

## 1. Outcome

`@avandar/utils` gains eight comparison helpers, and
`avandar/property-helper-callbacks` (avlint-ts-012) points inline callbacks to
the helper that says the same thing. These two calls:

```ts
versions.some((version) => {
  return version > 0;
});
versions.every((version) => {
  return version >= 0;
});
```

are reported, and `--fix` turns them into `versions.some(valGt(0))` and
`versions.every(valGte(0))` with the import added.

The same change widens the rule's existing `prop` and `propEq` checks and
converts every callback in the repository that the rule reports. `pnpm lint`
and `pnpm type-check` pass at the end.

**Why it is worth doing.** The rule page carries this text:

> A named helper says what the callback checks and helps avoid visual noise.
> `versions.some(valGt(0))` reads as one phrase, while the inline form makes
> the reader check the parameter, the braces and the return to learn the same
> thing.

## 2. Out of scope

- Helpers for null, undefined or truthiness. `isDefined`, `isNonNullish` and
  their siblings already cover those.
- Dotted `prop`, `propEq` and `propNotEq` reports. Section 5 gives the reason.
- Any runtime change to an existing helper.
- Wider checks for JavaScript files. They keep today's behavior.

## 3. The new helpers

| Helper | Returns a function that checks |
| --- | --- |
| `valGt(threshold)`, `valGte(threshold)` | `value > threshold`, `value >= threshold` |
| `valLt(threshold)`, `valLte(threshold)` | `value < threshold`, `value <= threshold` |
| `propGt(path, threshold)`, `propGte(path, threshold)` | the property at `path` with `>`, `>=` |
| `propLt(path, threshold)`, `propLte(path, threshold)` | the property at `path` with `<`, `<=` |

- They compare numbers, strings, bigints and dates. Both sides must be the same
  kind: TypeScript rejects a number against a string, and a value that may be
  null or undefined.
- `path` takes dot notation, as `propEq` does. A key without a dot is a plain
  property read. A dotted path throws when a key on it is missing, which is
  what `getValue` already does.
- JavaScript's own operators do the comparing, so `NaN` compares false and
  strings compare by UTF-16 code unit.
- Each helper has its own folder and test file, an export in
  `packages/shared/utils/src/index.ts` and a README row.

Two shared types back them. `Comparable` is the union of the four kinds.
`ComparableKind<T>` widens a literal threshold to its kind, so `valGt(0)`
accepts any number.

## 4. Type changes to existing helpers

`prop`, `propEq`, `propNotEq`, `valEq` and `valNotEq` get new signatures.
Their runtime behavior does not change.

**The problem.** The rule sees syntax, not types, so a fix is only safe when
the helper accepts what `===` accepted and narrows no further than the
callback did. Today's signatures fail both ways:

- They reject valid comparisons, such as a `string` property against a
  `string | undefined` variable, and any key of a generic item type.
- `names.filter(valNotEq(name))` with `name: string` narrows `string[]` to
  `never[]`, and nothing reports an error.
- `propEq` never narrows, while TypeScript infers a type guard for
  `(shape) => shape.kind === "circle"`.

**The new behavior.**

| Helper | Accepts | Narrows |
| --- | --- | --- |
| `prop` | any key, including keys of a generic type, or a dotted path | not applicable |
| `propEq`, `propNotEq` | any value the property's type overlaps, so a number against a string is still rejected | only when the value is a single literal that splits a union into matching and other members |
| `valEq`, `valNotEq` | any value | only when the value is a single literal |

A **single literal** is a type with exactly one value, such as `"circle"`,
`3`, `true` or `null`. A wide type, a union, a branded string and `any` are
not. An item that differs from a `string` variable can still be any string, so
narrowing there would be wrong.

Calls that pass three explicit type arguments, such as
`propEq<Item, "status", string>("status", "open")`, keep compiling.

## 5. What the rule reports

### Where

The option `canImportUtils` says that the files it applies to can load
`@avandar/utils`. The root `.oxlintrc.json` turns it on for `**/*.{ts,tsx}`
and leaves it off where the import would fail or be circular:

- `packages/lint`, `packages/shared/{logger,plugin-manifest,utils}`,
  `packages/web/{browser-utils,hooks,plugin-sdk,plugin-ui}`, `plugins`,
  `apps/{desktop,difit-wrapper}`;
- code that plain Node or a Vite config loads:
  `scripts/{agent-frontends,ci,docs,lint-benchmark,plugins,reviews,skills,test-runners,vite-plugin-ava-plugins,vitest-test-classifier}`,
  `tests/plugins`, `tests/vitestAliases.ts` and `**/*.config.ts`.

Without the option, and in JavaScript files, the rule keeps its current
boundary: `map` and `filter` on a literal array of plain data, in a file that
already imports the package.

The coverage command proves `literal-property-map` and
`literal-property-equality` under the root configuration. With the option on,
both are proven in any TypeScript file, not only in one that imports the
helper. JavaScript files keep today's result. The new shapes stay under
`unsupported-shapes`.

### Which callbacks

An anonymous arrow or function with one parameter that does nothing but return
one of these expressions. The parameter is a name, or a destructuring pattern
with a single property, which may nest and rename. The receiver can be
anything, including an optional call such as `rows?.map(...)`.

| Returned expression | Methods | Helper |
| --- | --- | --- |
| `row.key` | `map`, `flatMap` | `prop` |
| `row === v`, `row !== v` | `filter`, `find`, `findIndex`, `findLast`, `findLastIndex`, `some`, `every` | `valEq`, `valNotEq` |
| `row.key === v`, `row.key !== v` | the same seven | `propEq`, `propNotEq` |
| `row > v`, `>=`, `<`, `<=` | the same seven | `valGt`, `valGte`, `valLt`, `valLte` |
| `row.key > v` or `row.a.b > v`, `>=`, `<`, `<=` | the same seven | `propGt`, `propGte`, `propLt`, `propLte` |

Either operand order counts: `0 < row` becomes `valGt(0)`.

`v` is a number (including a negative one), string, bigint or boolean literal,
or a name that keeps one value: an import, or a variable or parameter that is
never reassigned.

### Which callbacks it leaves alone

| Left alone | Reason |
| --- | --- |
| The operand is a call, a member read or any other expression | It would run once instead of once per item |
| The operand is a `const` declared later in the same function, or the variable being declared | The helper would read it before it has a value |
| `row.key` as a true/false test in `filter`, `some` and the rest | `prop` returns the value, and the narrowing would be lost |
| `.length` | It reads worse as a helper |
| Dotted reads and dotted `===` or `!==` | The dotted lookup throws on a missing key where inline code gives `undefined`. Ordering is different: TypeScript already rejects a value that may be missing |
| Comparison with null or undefined | It needs narrowing, and dedicated guards exist |
| A type annotation, type parameter, `async`, default value or function name on the callback | The helper would drop it |
| `?.` or `!` inside the callback | No helper does the same |
| Code sent into a browser page through `evaluate`, `evaluateAll`, `evaluateHandle`, `waitForFunction`, `addInitScript`, `$eval` or `$$eval`, inline or as a function named in the same file | The imported helper does not exist in the page |
| A `vi.mock`, `vi.doMock` or `vi.hoisted` factory | It can run before the imports |

A function that one file defines and another file sends into a page is out of
reach for a rule that reads one file at a time. No such function has a matching
callback today. The rule page says so.

### Type predicates

TypeScript infers a type guard from some callbacks, and a helper that returned
a plain `boolean` would lose it. In this repository 25 reported property
comparisons in `filter`, `find`, `findLast` and `every` rely on that, and all
25 compare with a string literal. The signatures in section 4 narrow in exactly
that case. Ordering comparisons never narrow.

## 6. Messages and fixes

Each report names the exact replacement:

```text
avlint-ts-012: Use a named helper for a callback that only reads or compares a
value. This callback does the same as `valGt(0)`. Write `.some(valGt(0))` with
the helper from `@avandar/utils`. See
packages/lint/docs/rules/property-helper-callbacks.md.
```

`--fix` replaces the callback and makes sure the helper is imported:

1. A helper the file already imports is reused, under its local name.
2. Otherwise the name joins the file's named runtime `@avandar/utils` import. A
   bare `import "@avandar/utils"` becomes a named one.
3. Otherwise a new import goes below the last import. A file whose
   `@avandar/utils` import is used only for types also gets a new import,
   because another rule can turn that one into `import type` in the same pass.
4. In a module without imports, it goes above the first statement and the
   comments attached to it, and below directives and file comments.

When a file needs an import edit, one combined edit holds the import and every
replacement, and each report carries it. A single pass can then never leave a
helper without its import. Oxlint applies the edit once and still lists the
file's other reports in that run, so a second run is needed to see a clean
result. A second `--fix` changes nothing.

A callback is reported without a fix when:

- it contains a comment, which needs a new home;
- the helper's name is already used for something else in the file, or the
  helper is imported there only for its type;
- the file is a script with neither imports nor exports, where an import would
  turn it into a module.

A fix can also fail to type-check, in rare shapes such as an array typed as a
union of array types. The rule cannot see that. The repair is to keep the
callback, with a disable comment that gives the reason.

## 7. Structure

| Unit | Responsibility |
| --- | --- |
| `property-helper-callbacks.js` | Rule metadata, options, reporting, and the existing literal-row path |
| `propertyHelperShapes.js` | Matches a callback's syntax to a helper, a path and an operand |
| `propertyHelperOperands.js` | Decides whether an operand keeps one value |
| `propertyHelperContexts.js` | Finds browser page code and mock factories |
| `propertyHelperFixes.js` | Plans imports and builds the edits |
| `scopeLookup.js` | Gains a lookup by name at a given node |

`utilityImports.js` stays as it is. The literal-row path and
`optional-array-candidates` use it.

## 8. Converting the repository

The rule stays at `error`, so every report is repaired in this pull request.

| Group | Count | Repair |
| --- | --- | --- |
| Fixed by `--fix` | 1,994 | Automatic |
| Fix does not type-check | 7, in 4 files | Keep the callback, with a disable comment that gives the reason |
| Callback contains a comment | 4, in 3 files | Move the comment above the call, then use the helper |

That is 2,005 callbacks in 1,165 files. The seven are three reads of a generic
type's optional key in `ColumnCodesModule.ts`, and four reads from an array
typed as a union of array types, in the video producer's
`tableCues.integration.test.ts`, `lunchWords.integration.test.ts` and
`fontOracleRepertoire.integration.test.ts`.

The commits are, in order: helpers and types; the rule with its tests,
documentation and the `.oxlintrc.json` switch; the conversion, made only by
`--fix`; the hand repairs; formatting. The conversion is reproducible. When
another branch conflicts with it, take that branch's files and run `--fix`
again.

### Evidence

- A syntax census found the candidates. A working prototype of the rule, run on
  a copy of every tracked TypeScript file, reported the same callbacks file by
  file, plus 21 in `supabase/functions` that the census had left out.
- The prototype's `--fix` output and the new signatures were type-checked
  together, in memory, across the app, Node, video producer, producer tools,
  ETL and utils projects. Only the seven known callbacks failed, and no file
  the fix had not touched gained an error. With the 11 hand repairs applied, all
  six projects have no errors and the rule has no reports.
- With today's signatures the same conversion gives 117 type errors and 37
  results that silently become `never[]`.
- A Deno check of the converted copy, including `supabase/functions`, passes.
- The converted copy gives the same test results as the unconverted one in the
  frontend suite. Its package and server suites and the producer's converted
  test files pass too, except where the copy lacked a prerequisite: a Git
  checkout, a local key, the licensed product build or the font reference
  browser.

## 9. Testing

- **Helpers:** each operator at, above and below the threshold for every kind,
  dotted paths, `NaN`, and rejected type combinations with `@ts-expect-error`.
- **Signatures:** `expectTypeOf` tests for accepted values, narrowing on a
  single literal, and no narrowing on a variable or union.
- **Rule:** fixtures linted with the real `oxlint` binary: one per operator,
  method, shape, operand kind and import placement, with exact output, and a
  second `--fix` that changes nothing.
- **Refusals:** one fixture per guard, which fails when that guard is removed.
- **Existing suites:** the literal-row, native proof and rule page tests pass
  unchanged. The coverage and combined-fix tests that expected no report
  without an import now expect one in TypeScript, and gain a JavaScript case
  for the old boundary.
- **Converted code:** the tests of every package the conversion touches.

## 10. Documentation

- The rule page, `packages/lint/rules.yaml` and its row in
  `packages/lint/README.md` describe the new boundary.
- The avlint-ts-012 section of the `avandar-code-review` fallback checklist
  names the comparison helpers and the cases that stay inline. It stops
  recommending dotted reads where a key on the path may be missing.
- The utils README lists the eight helpers.
- This spec moves to `docs/archive/` in the same pull request.

## 11. Decisions

Every choice is the owner's. "Followed" says whether it matched the
recommendation.

| ID | Question | Chosen | Not chosen | Followed |
| --- | --- | --- | --- | --- |
| F1 | What the comparison helpers accept | Numbers, strings, bigints and dates, with matching operand types | Numbers only (recommended). Numbers and bigints | No |
| F2 | Paths in the `prop*` helpers | Dotted paths, as in `propEq` | Top-level keys only | Yes |
| F3 | Less-than helpers | Add all four, with lint coverage | Only the four greater-than helpers | Yes |
| F4 | Operands and parameters the rule covers | Literals, stable variables and destructured parameters | Without destructured parameters (recommended). Literals only | No |
| F5 | Existing `prop` and `propEq` checks | Widen them in this pull request | Keep their boundary (recommended) | No |
| F6 | Existing callbacks | Convert them now and keep `error` | Warn first. Disable each one | Yes |
| F7 | Fixes | Fix wherever it is safe, report the rest | Report only | Yes |
| F8 | Rationale text | New named-helper wording that includes "avoid visual noise" | The checklist's wording (recommended). The new wording without that phrase. No rationale | No |
| G1 | Signatures of the five existing helpers | Update the types, keep the runtime | Keep the types and leave about 273 callbacks unfixed. Keep the types and repair every error by hand | Yes |
| G2 | Size of this pull request | The full conversion, with the automatic part in its own commit | Leave the video producer for later | Yes |
| G3 | This design and the rationale text | Approved | Revise | Yes |
