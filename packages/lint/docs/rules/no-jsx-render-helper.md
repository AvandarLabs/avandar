# Extract JSX-only helpers as components

`avlint-ts-033` reports a private top-level function that only returns JSX and
is called directly from a component's returned JSX. It reports the helper once,
even when called more than once. The separate [component count rule](one-component-per-file.md)
checks component declarations.

```tsx
function badge() { return <i />; }
export function Row() { return <>{badge()}</>; }
```

Move the helper to a component file and render it as JSX:

```tsx
import { Badge } from "./Badge";
export function Row() { return <Badge />; }
```

Alternatively inline small markup or use data when that better expresses the
intent. Calling a function and rendering a component can differ in hook and
identity semantics, so check the behavior and props before moving it. The rule
has no automatic fix because choosing a component name and file needs context.

It excludes exported functions, hooks, uppercase components, escaped or
reassigned bindings, nested callback calls, and bodies with control flow or
nontrivial preceding statements. Ambiguous cases remain for review.

```tsx
// oxlint-disable-next-line avandar/no-jsx-render-helper -- Legacy rendering contract
function badge() { return <i />; }
```
