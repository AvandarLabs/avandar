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

The `import/no-default-export` overrides in the root `.oxlintrc.json` turn the
rule off for files whose loader reads the default export. They cover these
shapes:

- config files, by the glob `**/*.config.{js,cjs,mjs,ts,mts,cts}`, read by
  Vite, Vitest, Playwright and other tools;
- declaration files, by `**/*.d.ts`;
- tool entry points, listed by exact path or a narrow glob: Oxlint and
  Stylelint plugin entries, Playwright global setup and teardown, React Email
  templates and Avandar plugin entries;
- a bundler alias target that stands in for a package whose default export
  its importers read, listed by exact path: the video producer's Knex shim.

Each entry point is listed on its own, so other files near one, such as
email helpers in a subfolder, are still reported. The override is the
source of truth for the current list.

ETL pipeline scripts are not listed because they need no default export.
`@avandar/etl` reads a catalog field mapper
(`apps/pipeline-server/pipelines/*/mappers/*/*.ts`) or a listing download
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

A reason can continue on the next line of a `/* */` directive.
