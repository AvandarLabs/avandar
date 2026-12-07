# Public documentation

| Catalog ID | Oxlint rule | Requirement |
| --- | --- | --- |
| `avlint-common-005` | `avandar/public-documentation` | Attach JSDoc to local exports and to public class methods. |
| `avlint-ts-018` | `avandar/no-main-export-file-header` | Put file-level context on the local export that matches the basename. |
| `avlint-ts-019` | `avandar/export-key-documentation` | Attach JSDoc to statically named keys of exported TypeScript object literals or document the corresponding type members. |

## Attach documentation to the public declaration

A nonempty JSDoc block on the declaration counts. A blank line breaks
attachment. A neighboring lint directive may intervene without breaking
attachment. Document an overload group once, preferably on the first public
signature. For a local binding exported under an alias, document its
declaration. Re-exports from another module are documented in their owner.
For a class method, documentation on the matching member of a local
implemented interface or type also counts for the instance method.

```ts
// Invalid
export function readTotal(): number {
  return 0;
}

// Valid
/** Returns the total displayed in the report footer. */
export function readTotal(): number {
  return 0;
}
```

## Fold the file header into the main export

This applies before or among imports and directly after imports, up to the
first substantive statement. Move useful context from a detached block into
the matching export's JSDoc. Leave legal notices and tool directives in place.
A test file or a collection without a namesake export may keep a file header.

## Document the exported object key or its owning type

```ts
// Invalid
/** Access to the daily report totals. */
export const Report = { readTotal };

// Valid
/** Access to the daily report totals. */
export const Report = {
  /** Returns the total displayed in the report footer. */
  readTotal,
};
```

When a local interface or type already documents the matching member, the
object can reuse it via an annotation or `satisfies`. Spreads, dynamically
computed names, objects returned by factories and opaque external types
require review of the declaration that owns their API. Nested object data
belongs to its parent key. When the existing
[export-key fixer](module-member-jsdoc.md) can move the only local helper's
docs to its key, the fixer rule owns that diagnostic.

Keep documentation about the public purpose and observable result. Review
still assesses the content and whether it is useful to the callers. These
rules have no autofix. Use a narrowly scoped, reasoned disable for an
exception such as a vendored declaration that must match its source.
