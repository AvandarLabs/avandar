# Test DOM environment directive

`avandar/test-dom-environment-directive` (avlint-ts-059) reports a frontend
`.test.ts` file that reads a browser-only global without declaring a Vitest
environment. `.ts` tests run in the node environment by default, so the test
would crash. The fix inserts `// @vitest-environment happy-dom` as the first
line.

```ts
// Reported
it("clears storage", () => {
  localStorage.clear();
});

// Expected
// @vitest-environment happy-dom
it("clears storage", () => {
  localStorage.clear();
});
```

Only `.test.ts`, `.test.mts` and `.test.cts` files are checked. `.tsx` tests
already run in a DOM environment. Files under `apps/`, `packages/`,
`tests/e2e/` and `shared/lib/` are skipped because the frontend runner
excludes them.

Detection reads unresolved global references to a closed list of DOM-only names
(`window`, `document`, `localStorage`, `HTMLElement`, `MutationObserver`, and
similar). Names that Node also provides (`navigator`, `Event`, `location`) are
left out, so a node test is never pushed into a DOM environment. A `typeof`
probe, a locally declared name, and a file that already has any
`@vitest-environment` or `@jest-environment` directive are all ignored.
