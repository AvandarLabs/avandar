# Early-exit loops

`avandar/early-exit-loops` (avlint-common-009) reports an early-exit loop
that `find`, `findIndex`, `some` or `every` expresses without contortions.
An early exit is a fair reason for an imperative loop, except when one of
these methods says the same thing directly. It reports each loop once, at the
loop, with no fix.

The rule runs beside [`avandar/collection-loops`](imperative-syntax.md),
which reports the same loop. Disables are per rule, so a reasoned
`avandar/collection-loops` disable that names early exit does not hide this
report.

```text
avlint-common-009: Write an early-exit search as `find`, `findIndex`, `some`
or `every`. This `for...of` loop returns at the first match, like `every`.
Rewrite it with `every`. See packages/lint/docs/rules/early-exit-loops.md.
```

## Examples

```ts
// Reported
for (const item of secondArray) {
  const hashedItem = hashFn ? hashFn(item) : item;
  if (!firstArrayAsSet.has(hashedItem)) {
    return false;
  }
}
return true;

// Expected
return secondArray.every((item) => {
  return firstArrayAsSet.has(hashFn ? hashFn(item) : item);
});
```

## Repair

The message names the method that matches what the loop returns:

| Loop returns at the match | Statement after the loop | Method |
| --- | --- | --- |
| The loop item, or `items[i]` | `return undefined` or `return` | `find` |
| The index `i` | `return -1` | `findIndex` |
| `true` | `return false` | `some` |
| `false` | `return true` | `every`, with the condition negated |
| `[i, j]` from an inner walk | `return undefined` | Nested `findIndex` calls |

- **Move the `const` declarations into the callback.** They run once per
  element in the loop and once per call in the callback, so nothing changes.
- **Negate the condition for `every`.** A loop that returns `false` when an
  element fails keeps the elements that pass, so the callback returns the
  opposite of the loop's `if` test.
- **Find a pair with nested `findIndex` calls.** The inner call skips
  positions up to the outer index, and the outer call stops at the first
  element with a partner:

```ts
let rightIndex = -1;
const leftIndex = clusters.findIndex((left, leftPosition) => {
  rightIndex = clusters.findIndex((right, rightPosition) => {
    return rightPosition > leftPosition && shouldMerge(left, right);
  });
  return rightIndex !== -1;
});
return leftIndex === -1 ? undefined : [leftIndex, rightIndex];
```

- **Spread or `Array.from` a `Set`, `Map`, string or other non-array
  iterable first.** The array methods exist only on arrays, so a `for...of`
  loop over another iterable needs `[...values]` or `Array.from(values)`
  before the call.

`some` and `every` skip the holes of a sparse array, where a `for...of` loop
or index walk visits each hole as `undefined`. `find` and `findIndex` visit
holes too. Check the callers before rewriting a `some`- or `every`-shaped
loop that may see sparse arrays.

## What is reported

A `for...of` loop, or a plain zero-based, unit-step index walk
(`for (let i = 0; i < items.length; i++)`, the shape
[`avandar/collection-loops`](imperative-syntax.md#what-is-reported) reports),
when all of these hold:

- its body is zero or more `const` declarations followed by exactly one `if`
  with no `else`, whose consequent is only a `return`, bare or in a block;
- that `return` gives the loop item (the `for...of` variable, when the loop
  head declares one plain name, or `items[i]` for the walked array), the
  index `i`, or the literal `true` or `false`;
- the statement right after the loop, in the same block, returns the
  matching not-found value from the table above;
- nothing in the loop, outside nested functions, is an `await`, `yield`,
  assignment, update expression, `break`, `continue`, `delete` operator or a
  call to a method named `push`, `set`, `add` or `delete`.

It also reports an index walk whose body is only an inner walk
`for (let j = i + 1; j < items.length; j++)` that matches the shape above
and returns `[i, j]`, followed by `return undefined`.

Anything else is not reported: `for...in`, `for await`, `while` and `do`
loops, a `for...of` loop that assigns an outer binding
(`for (item of items)`), a destructured binding returned as the item
(`for (const [key, value] of entries)` returning `key`), other `for` shapes
such as a stride or a start above `0`, a labeled loop, a loop that
accumulates or mutates, an `else` branch, other statements in the body or
before the `return`, a computed return value such as `item.name`, and a loop
followed by anything but the matching `return`.

## Reasoned disables

A loop this rule reports has a direct method equivalent, so a disable is
rarely right. Valid reasons:

- **Sparse-aware `some` or `every`**, where callers pass sparse arrays and
  each hole must be checked as `undefined`.

When another real constraint needs the loop, such as a hot path where a
measured callback cost matters, name it in the reason. A loop kept this way
also needs its `avandar/collection-loops` disable, so list both rules in one
directive:

```ts
/* oxlint-disable-next-line avandar/collection-loops, avandar/early-exit-loops
   -- Measured hot path */
```
