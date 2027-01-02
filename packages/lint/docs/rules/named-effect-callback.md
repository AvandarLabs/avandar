# Named effect callback

`avandar/named-effect-callback` (avlint-ts-034) reports an anonymous callback
whose own body spans lines when passed directly to React's `useEffect`.

## Examples

```tsx
// Reported
useEffect(() => {
  synchronize();
}, []);

// Expected
useEffect(function synchronizeState() {
  synchronize();
}, []);
```

## Repair

Give the callback a descriptive name. A named function expression preserves the
callback's placement and cleanup return. If extracting it, preserve the closure
and cleanup behavior. Converting an arrow to a function changes lexical `this`
and `arguments`, so check those before converting. No automatic fix can choose
a meaningful name safely.

## Not reported

Named callbacks and references, single-line callbacks, `useLayoutEffect`, type
imports, unrelated imports, optional and computed calls are excluded. A local
binding that shadows the React import is not treated as React.

## Reasoned disables

```ts
// oxlint-disable-next-line avandar/named-effect-callback -- Framework requires this inline callback
useEffect(() => {
  synchronize();
}, []);
```
