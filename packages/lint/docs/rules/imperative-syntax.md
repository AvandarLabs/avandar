# Imperative collection loops

`avandar/collection-loops` (avlint-common-009) reports a loop that walks a
collection: a `for...of` loop, a `for...in` loop, or an index `for` loop over
a `.length`. Collections are iterated with array methods, and a loop is kept
only when it needs semantics an array method does not give, with a reasoned
disable that says which. It reports each loop once, at the loop, with no fix.

```text
avlint-common-009: Iterate collections with array methods such as `map`,
`filter` and `reduce`. This `for...of` loop walks a collection. Rewrite it
with an array method, or keep it with a reasoned disable when it needs early
exit, sparse-array or mid-loop-mutation semantics. See
packages/lint/docs/rules/imperative-syntax.md.
```

## Examples

```ts
// Reported
const names: string[] = [];
for (const user of users) {
  if (user.isActive) {
    names.push(user.name);
  }
}

// Expected
const names = users
  .filter((user) => {
    return user.isActive;
  })
  .map((user) => {
    return user.name;
  });
```

## Repair

- **Transform with `map`, `filter`, `flatMap` or `reduce`.** When the loop
  builds a new array or a single value, use the method that matches. This is
  the usual repair.
- **Run effects with `forEach`.** When the loop only performs side effects,
  such as logging or calling a setter, use `forEach`.
- **Stop early with `find`, `findIndex`, `some` or `every`.** When the loop
  breaks or returns at the first match, these methods stop at the same
  element, so early exit alone rarely needs a loop.
- **Walk an object with `Object.entries`, `Object.keys` or
  `Object.values`.** These replace a `for...in` loop and skip inherited keys.
- **Run awaits in parallel with `Promise.all(items.map(...))`.** When the
  passes do not depend on each other, this replaces a sequential awaited loop.
  When they must run in order, the loop's `await` already exempts it.
- **Keep the loop with a reasoned disable.** When the loop needs semantics an
  array method lacks, keep it and name the semantics in the reason. The
  exceptions are listed below.

## What is reported

- `for...of` loops, except `for await (...)` and
  `for (await using ... of ...)`.
- `for...in` loops.
- `for` loops that are a plain zero-based, unit-step walk over a `.length`:
  the init declares exactly one variable starting at the literal `0`
  (`let i = 0`, `var i = 0`), the test is exactly `i < <expression>.length`
  with a plain, non-optional `.length`, and the update is `i++`, `++i` or
  `i += 1`.

Every other `for` shape is out of scope and not reported: a start other than
`0`, `<=`, a reversed comparison (`items.length > i`), an extra condition
(`i < items.length && isRunning`), `items["length"]`, a stride (`i += 4`),
`i = i + 1`, a decreasing walk, more than one declarator, an init that
assigns instead of declaring, a test without `.length` (`i < count`), and
`for (;;)`. An index walk whose body assigns or increments its own index
variable, outside a nested function, is not reported either, since it skips
or repeats elements. A binding that shadows the index does not count.

`while` and `do...while` loops are out of scope.

## Loops that await or yield on every pass

A loop is not reported when an `await`, a `yield` or `yield*`, or an
`await using` declaration can run on each pass: anywhere in the loop body,
including inside an `if`, or in a `for` loop's test or update. Such a loop
does sequential asynchronous or generator work that array methods cannot
express. The `await` or `yield` must sit in the same function as the loop: one
inside a nested callback or nested generator does not exempt the outer loop.
It exempts every loop in that function whose body, test or update holds it,
so an `await` in an inner loop's body exempts the outer loop as well.

An `await` or `yield` that runs once does not exempt the loop. One in the
iterable of a `for...of` or `for...in` loop
(`for (const row of await loadRows())`) or in a `for` loop's init is
evaluated before the first pass, so the loop is still reported.

## Reasoned disables

A reasoned disable is right when the loop needs one of these semantics. The
reason names it:

- **Early exit across nested loops**, where `find` or `some` cannot stop the
  outer walk.
- **Lazy evaluation** that stops at the first result without computing the
  rest.
- **A collection that grows during the walk**, such as a breadth-first queue.
- **A character scan** of a string, where splitting the string into an array
  first would copy it.
- **`for...in` semantics**, such as seeing inherited enumerable keys, in a
  shared object primitive.
- **Iterator semantics** in a shared primitive that accepts any iterable.
- **Sparse-array awareness** together with early exit.

```ts
// oxlint-disable-next-line avandar/collection-loops -- Character scan
for (let index = 0; index < text.length; index += 1) {
```

When the reason does not fit on one line, use the two-line block form:

```ts
/* oxlint-disable-next-line avandar/collection-loops --
   Breadth-first queue grows during the walk */
for (const route of queue) {
```

The codebase carries 13 such disables:

| Reason | Files |
| --- | --- |
| Breadth-first queue grows during the walk | `apps/ava-video-producer/src/stock/presets/ComputeCapacityConsolidation/findJobRoute.ts` |
| Nested pair search exits at the first match | `src/workers/pdfSniff/assembleLabels/assembleLabels.ts` |
| Lazy verdicts stop at the first pass | `scripts/ai-eval/grading/ResultChecks.ts` |
| Character scan | `apps/ava-video-producer/src/videoTheme/VideoThemeHashes/VideoThemeHashes.ts`, `packages/shared/utils/src/encoding/base64ToUint8/base64ToUint8.ts`, `shared/agent/pageContext/agentBlockText.ts`, `shared/connectors/open-data/acquireOpenDataColumnTypeSample/acquireOpenDataColumnTypeSample.ts` |
| `for...in` sees inherited enumerable keys and exits early | `packages/shared/utils/src/guards/isEmptyObject/isEmptyObject.ts` |
| Live `for...in` semantics in a shared primitive | `packages/shared/utils/src/objects/objectFilter/objectFilter.ts`, `packages/shared/utils/src/objects/objectValuesMap/objectValuesMap.ts` |
| Iterator semantics in a shared primitive | `packages/shared/utils/src/sets/makeSet/makeSet.ts`, `packages/shared/utils/src/maps/makeIdLookupMap/makeIdLookupMap.ts` |
| Early exit over sparse-aware iteration | `src/lib/utils/arrays/areArrayContentsEqual/areArrayContentsEqual.ts` |
