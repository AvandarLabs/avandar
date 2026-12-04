# Named exports

Named exports (avlint-ts-020) are enforced by the built-in
`import/no-default-export` rule, printed as `import(no-default-export)`. It
reports every default export, including `export default ...`,
`export { value as default }` and `export { default } from "..."`, in `.js`,
`.jsx`, `.ts` and `.tsx` files. It offers no fix.

```text
src/lib/formatDate.ts:1:8: error import(no-default-export): Prefer named
exports help: Replace this default export with a named export.
```

## Examples

```ts
// Reported
export default function formatDate(date: Date): string {
  return date.toISOString();
}

// Expected
export function formatDate(date: Date): string {
  return date.toISOString();
}
```

## Repair

- **Export the value by name.** Drop `default` and export the function,
  component or constant under the name its file is named after. Update each
  importer from `import formatDate from "./formatDate"` to
  `import { formatDate } from "./formatDate"`.
- **Re-export a library default under a name.** When a module only forwards
  another package's default export, write
  `export { default as Editor } from "some-editor"`.
- **List a tool entry point.** When a tool loads the file's default export by
  path, as a config file, plugin entry or setup script does, the file keeps
  its default export. Add it to the `import/no-default-export` override in the
  root `.oxlintrc.json` next to the entry points already listed, rather than
  disabling the rule inline.

## Not reported

The root configuration turns the rule off for files whose loader reads the
default export:

| Files | Loaded by |
| --- | --- |
| `**/*.config.{js,cjs,mjs,ts,mts,cts}` | Vite, Vitest, Playwright and other tools reading their config |
| `**/*.d.ts` | Declaration files describing modules that export a default |
| `eslint/video-theme-restrictions.js`, `eslint/plugin-restrictions.js` | Oxlint `jsPlugins` |
| `packages/lint/typescript/src/oxlint/index.js` | Oxlint `jsPlugins` |
| `packages/lint/css/src/stylelint/index.js` | Stylelint `plugins` |
| `packages/lint/core/src/__tests__/agentOutputVariants.fixtures.js` | Oxlint `jsPlugins` in the agent output tests |
| `tests/e2e/setup/globalSetup.ts`, `tests/e2e/setup/globalTeardown.ts` | Playwright `globalSetup` and `globalTeardown` |
| `shared/emails/*.tsx` | React Email templates, top level only |
| `plugins/*/src/index.tsx` | The Avandar plugin loader |

The globs are exact. A helper file under `shared/emails/lib/`, or any file in
a plugin's `src/` other than `index.tsx`, is still reported.

ETL pipeline scripts are not listed because they need no default export.
`@avandar/etl` reads a catalog field mapper
(`apps/pipeline-server/pipelines/*/mappers/*.ts`) or a listing download
script (`apps/pipeline-server/pipelines/*/download/*ListingDownload.ts`)
through the named export that matches the script file's base name:
`socrataDomains.ts` exports `socrataDomains`. A default export is not read,
and a script without the named export fails to load with an error naming the
export it expected.

## Reasoned disables

A reasoned inline disable fits a one-off file that a third-party tool loads by
its default export when listing it in the override would be misleading, such
as a fixture that exists only to be loaded by one test:

```ts
// oxlint-disable-next-line import/no-default-export -- Loaded by plugin test
export default createPlugin();
```

When the reason does not fit on one line, use the two-line block form:

```ts
/* oxlint-disable-next-line import/no-default-export --
   The vendor CLI imports this script and calls its default export */
export default runMigration;
```
