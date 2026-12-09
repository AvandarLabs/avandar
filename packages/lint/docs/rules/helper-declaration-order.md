# Helper declaration order

`avandar/helper-declaration-order` (avlint-ts-022) reports a module-private
helper declared below the first export that uses it. A file reads helpers
first and its entry point last, so a reader meets each helper before the call
that depends on it. It reports each helper once, at its name, with no fix.

```text
avlint-ts-022: Declare a helper above the first export that uses it.
`_formatTotal` is declared below `formatInvoice`, which uses it. Move
`_formatTotal` above `formatInvoice`. See
packages/lint/docs/rules/helper-declaration-order.md.
```

## Examples

```ts
// Reported
export function formatInvoice(invoice: Invoice): string {
  return `${invoice.id}: ${_formatTotal(invoice)}`;
}

function _formatTotal(invoice: Invoice): string {
  return invoice.total.toFixed(2);
}

// Expected
function _formatTotal(invoice: Invoice): string {
  return invoice.total.toFixed(2);
}

export function formatInvoice(invoice: Invoice): string {
  return `${invoice.id}: ${_formatTotal(invoice)}`;
}
```

## Repair

- **Move the helper up.** Cut the helper, with its comments, and paste it
  directly above the export the message names. Types, constants and a
  component's `Props` stay above the helpers.
- **Move a shared helper above the first user.** When several exports use
  the helper, the message names the first of them. Placing the helper there
  satisfies every later export too.
- **Move the whole chain.** A helper used only through another helper is
  reported against the export at the top of the chain. Move each reported
  helper above that export. Their order among themselves is free.

## What is reported

A helper is a top-level function declaration or a `const` bound to an arrow
function or function expression that the file does not export, by
declaration, by an `export { ... }` list or by `export default <name>`. A
helper is reported when an export uses it, directly or through other
helpers, and the helper is declared below the first such export.

The rule runs only in a file with a single entry point:

- an export named after the file, the name up to the first dot, as
  `formatInvoice` in `formatInvoice.ts` or `export { format as formatInvoice }`;
- or, when no export has that name, a file with exactly one value export.

Type-only exports do not count. An `export *` re-export rules out the
single-export case.

## Not reported

- **A file with several exports and none named after it**, such as a
  `*Helpers.ts` file. Keep each helper beside the export it serves.
- **Mutual recursion.** A helper that uses the export it serves, directly or
  through other helpers, cannot be ordered before it.
- **Helpers no export uses**, such as one only top-level test code calls.

A reasoned disable is rarely right, since the move never changes behavior:
function declarations hoist, and moving a `const` helper up only removes a
use before its declaration.
