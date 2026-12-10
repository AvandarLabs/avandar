# Require imperative reason

`avandar/require-imperative-reason` (avlint-common-009) reports a `while`,
`do...while` or `for` loop bounded by a `.length` that
[`avandar/collection-loops`](imperative-syntax.md) leaves out: a reverse
walk, a stride, a queue drained by `while`, a scan with variable steps, an
index walk that skips elements by writing its own index. Such
a loop walks a collection or a string, so it stays only with a reasoned
disable that names the semantics it needs. It reports each loop once, at the
loop, with no fix.

```text
avlint-common-009: Iterate collections with array methods, or give an
imperative loop a reasoned disable. This `while` loop is bounded by a
`.length`, so it walks a collection. Rewrite it with an array method, or keep
it with a reasoned disable that names the semantics it needs, such as a
reverse walk, a stride or a queue that grows during the walk. See
packages/lint/docs/rules/require-imperative-reason.md.
```

## Examples

```ts
// Reported
let index = 0;
while (index < rows.length) {
  consume(rows[index]);
  index += 1;
}

// Expected
rows.forEach((row) => {
  consume(row);
});
```

## Repair

- **Rewrite it with an array method.** A loop that visits every element once
  in order is a `forEach`, `map`, `filter` or `reduce`. A reverse walk is
  often `toReversed()` followed by one of them.
- **Keep it with a reasoned disable.** When the loop needs semantics an
  array method lacks, keep it and name them in the reason:
  - a character scan or tokenizer whose steps vary in width;
  - a stack or queue that grows or shrinks during the walk;
  - a stride over packed data, such as RGBA pixel bytes;
  - a walk from a computed start that stops at the first mismatch;
  - a dynamic-programming pass over index ranges.

```ts
/* oxlint-disable-next-line avandar/require-imperative-reason --
   Flood fill whose stack grows during the walk */
while (pending.length) {
```

A reason continues on the next line of a `/* */` directive when it does not
fit within 80 columns.

## What is reported

A loop whose test, or a `for` loop's init, reads a non-computed `.length`
outside nested functions: `i < items.length`, `queue.length > 0`,
`stack.length`, `items?.length`, or `let i = items.length - 1`.

That includes the plain zero-based index walk when its body assigns or
increments its own index outside nested functions, as in `i += 1` to skip an
escaped character. `avandar/collection-loops` leaves that walk out because it
skips or repeats elements. Writing a binding that shadows the index does not
count.

The inner `right = left + 1` walk of a nested pair search is reported here,
while the outer walk gets the `avandar/collection-loops` and
[`avandar/early-exit-loops`](early-exit-loops.md) reports. Rewriting the
search with nested `findIndex` clears all three.

## Not reported

- The plain zero-based index walk `avandar/collection-loops` reports: one
  whose body leaves its index alone.
- `for...of` and `for...in` loops, which `avandar/collection-loops` owns.
- A loop where an `await`, `yield` or `await using` runs on every pass, in
  its body, test or `for` update, outside nested functions. It does ordered
  asynchronous or generator work.
- A loop bounded by anything other than `.length`, such as a counter, a
  `["length"]` read, or a `.length` inside a callback in the test.
