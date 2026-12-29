# TypeScript rules

## Runtime coexistence: Browser, Node, and Deno

- This repo has shared code among browser, Node, and Deno runtimes.
- Because of Deno, any code reachable by Deno must import files with their extensions.

  Example:

  ```ts
  // Good - includes .ts extension
  import { foo } from "some/path/to/foo.ts";
  ```

  Deno-reachable paths include:
  `supabase/functions/`, `shared/` and `packages/shared/`

## General Code Style & Formatting

- Use JSDoc to document public classes and methods.
- JSDoc on functions should describe what the function is: its purpose and
  output at a high level. Do not use function JSDoc to explain interior
  implementation details, sequencing, branching, or helper mechanics. Use `//`
  comments inside the function body when a reader needs to understand how the
  function works. Exception: a function JSDoc may mention complex or
  unconventional architectural/design decisions only when understanding those
  decisions is crucial to developers using the function.
- Every docstring says what the documented thing is for, not only what it
  is: who calls or reads it, in what situation, and what they get from it. A
  reader deciding whether and how to use it should not have to search for its
  callers. This applies to functions, types, module objects, hooks,
  components, and constants alike.
  - **Tightly coupled code** exists for a fixed set of callers, so a new
    caller would be a design change. An example is a module that shares
    state between two specific parts of one feature. Name every caller by
    identifier, never by file path, as a complete list.
  - **Loosely coupled code** is meant for reuse: utilities, hooks, clients,
    models, components. Give one or two use cases, marked as examples ("for
    example", "such as"). Never name a file or a specific caller, so the
    docstring does not suggest tight coupling.
  - To decide, code that lives in a shared location or already has callers
    in more than one feature is loosely coupled. When unsure, treat it as
    loosely coupled: a use case stays true as callers change, and a caller
    list does not.
  - Aim for 2 to 6 lines of text. One line is enough only when it already
    says what the thing is for. Past 8 lines, a docstring is usually
    narrating the implementation, which belongs in `//` comments in the body.
  - Exceptions, which need no use: 1) a type that restates its fields or
    aliases another type; 2) a constant whose name and value already say
    what it is for; 3) a member of a module object whose use the module's
    own docstring already gives.

  This is bad (says what it is, not what it is for):

  ```ts
  /** Session-only target ownership shared by rendering and explicit edits. */
  export const DataVizRuntimeTargets = {
  ```

  This is good (tightly coupled, so it names its callers):

  ```ts
  /**
   * Remembers, for this browser session, which column each dashboard filter
   * applies to in each chart, so a filter that bound to a column ID keeps it
   * when the chart's SQL is edited. Nothing here is saved to the dashboard.
   *
   * Read and written by `useDataVizRuntimeColumnBindings` on render and by
   * `DashboardColumnBindingPreparation` at save, so a saved chart keeps the
   * filter targets the editor was already seeing.
   */
  export const DataVizRuntimeTargets = {
  ```

  This is good (loosely coupled, so it gives a use case):

  ```ts
  /**
   * Gets the query column ID of the one `QueryResult` column with this name,
   * matching exactly first and then case-insensitively. Undefined when none
   * or several match.
   *
   * Use it wherever something names a column but needs its ID, for example a
   * chart setting or a filter that was written against a column name.
   */
  export function getQueryColumnIdFromQueryResultColumnName(
  ```
- Do not use file-level comments in a file that has a main export. A file-level
  comment is a detached block comment that describes the file as a whole rather
  than a specific member; it counts as file-level whether it sits at the very
  top of the file or just below the import block. Document the file's members
  directly instead: attach JSDoc to each exported member, and fold any
  whole-file purpose or design context into the JSDoc of the main export (the
  member the file is named after). The main export must always carry its own
  block comment. IDE intellisense surfaces member comments, not detached file
  headers, so a file-level block leaves the real API undocumented in the editor.
- Exception: a file that has no main export may use a file-level comment to
  describe the whole file. "Main export" means the export whose name matches the
  file name; when none exists, a file-level comment is the right home for
  whole-file context. This covers test files (no export named after the file, so
  a header describing the suite is expected), and files that are a collection of
  same-kind exports with no single primary one (a `*.types.ts` type collection, a
  `*.constants.ts` bundle, or a group of sibling helpers).
- Comments describe the present, never the past. Do not write what a file,
  function, type, or module _used to_ do, what it was renamed from, what an
  earlier implementation looked like, or why it was changed. Git history already
  records that. A reader gets no help from it and has to work out which half of
  the comment still applies, and the claim rots as soon as the next change
  lands. Describe only the code as it exists today.

  This is bad:

  ```ts
  /**
   * Formats a row for display.
   *
   * This used to take the whole table and format every row, but that was slow
   * on large datasets, so now it only takes one row.
   */
  export function formatRow(row: Row): string {}
  ```

  This is good:

  ```ts
  /** Formats a single row for display. */
  export function formatRow(row: Row): string {}
  ```

- Exception: document a superseded approach when it is the more intuitive one
  and a future developer is likely to reach for it again. Write it as a warning
  about the present, not as history: say not to do X because it fails in way Y.
  Never phrase it as "we used to do X". The test is whether the sentence still
  reads correctly to someone who has never seen the old code.

  This is bad (history, and useless to a reader who never saw the old code):

  ```ts
  /**
   * Reads the workspace id from the route.
   *
   * We used to read it from the session, but that broke on hard refresh.
   */
  export function useWorkspaceId(): string {}
  ```

  This is good (a warning that stands on its own):

  ```ts
  /**
   * Reads the workspace id from the route.
   *
   * Do not read it from the session instead: the session is not yet populated
   * on a hard refresh, so the first render would get `undefined`.
   */
  export function useWorkspaceId(): string {}
  ```

- Comments never point at planning artifacts a reader cannot resolve from the
  codebase: roadmap phase numbers ("Phase 3"), plan or migration step labels
  tied to a doc ("Phase A" / "Phase B"), ticket or milestone labels, or any
  sequencing that lives outside the code. A human engineer reading the file
  has no access to that plan. Describe the actual behavior instead, for
  example "the background parquet transcode" rather than "Phase B".
  - Exception: when the code itself implements a real multi-phase process (a
    data migration, an import/transform pipeline, a render pass), it is fine,
    and good for greppability, to name those phases, as long as the name is
    descriptive and refers to the code rather than an external plan. Use a
    real name like "CSV Import Phase" or "CSV Transform Phase", never a bare
    "Phase A" or "Phase 2". The test: could a new engineer grep the name and
    understand it from the code alone? If yes it is a code phase and allowed.
    If it only makes sense against a roadmap or spec, it is banned.
- Do not use em dashes in comments. Prefer a period to separate clauses, a
  colon if the second clause is an explanation, or a hyphen (-) as a short
  dash for an interjected explanation.
- Do not use a semicolon in a comment where a period would be clearer by
  creating distinct sentences.
- **Use functional and declarative programming patterns.**
  - Avoid classes or imperative programming patterns.
  - Use higher-order functions (map, filter, reduce).
  - Avoid `for` and `while` loops.
- Use named exports instead of default exports.
- Limit comments to 80 characters per line.
- If a docstring fits in 80 characters, then single-line it. This is a
  formatting rule only: never cut a docstring's content to make it fit.
  Example:

  ```ts
  /** My single-line comment less than 80 characters*/.
  ```

- Never use single-line `if`s. Always use opening `{` and closing `}` even if
  there is only one statement to wrap. Examples:

  ```ts
  // Bad - inline if
  if (someCondition) doSomething();

  // Good - wrapped in braces
  if (someCondition) {
    doSomething();
  }
  ```

- Use string interpolation instead of concatenation. Examples:

  ```ts
  // Bad - concatenating with +
  const myString = "Hello, " + name;

  // Good - interpolation
  const myString = `Hello ${name}`;
  ```

- Do not introduce indirection that the inline form does not need. A named
  binding used in exactly one place makes the reader jump to a second location
  to learn something the call site could have shown them outright. When the
  value is small, inlining it is the more readable option, so choose that.

  Inline when all of these hold:
  - The binding is referenced exactly once.
  - It is a top-level `const` or a `_`-prefixed helper in the same file.
  - Inlined, it adds 5 lines or fewer at the use site. An object literal with
    4 or fewer properties and a function body of a single statement both
    qualify.

  This is bad:

  ```ts
  const metadata = {
    custom: {
      isDiscoveryContinuation: true,
    },
  } as const;

  function _isInternal(messageMetadata: MessageMetadata): boolean {
    return messageMetadata?.custom?.isDiscoveryContinuation === true;
  }

  export const DiscoveryContinuationMessage = {
    metadata,
    isInternal: _isInternal,
  };
  ```

  This is good:

  ```ts
  export const DiscoveryContinuationMessage = {
    metadata: {
      custom: {
        isDiscoveryContinuation: true,
      },
    } as const,

    isInternal: (messageMetadata: MessageMetadata): boolean => {
      return messageMetadata?.custom?.isDiscoveryContinuation === true;
    },
  };
  ```

  Keep the separate binding when any of these apply:
  - It is referenced more than once, now or by a test.
  - Inlining would push the enclosing literal or function past 5 added lines,
    where the extra nesting costs more than the jump.
  - The name is the only thing explaining an otherwise opaque value, such as a
    magic number or a regular expression.
  - It exists to give a value a stable identity, such as a module-level empty
    array used as a default for a prop or a hook dependency. Inlining it would
    build a new value on every call and defeat the reference check.
  - It is recursive, or a `const` whose use would precede its declaration.

  This rule runs before the helper-prefix and helper-ordering rules below. Those
  say how to write a helper that should exist; this one asks whether it should
  exist at all.

## Naming Conventions

- Use PascalCase for React components, classes, singleton class instances, or
  objects representing modules, namespaces, or static singletons.
- Use camelCase for variables, functions, and methods.
- Use UPPERCASE for environment variables or hard-coded constants.
- Event handlers should be prefixed with `on` (E.g. Good: `onSubmit`) instead of
  `handle` (e.g. Bad: `handleSubmit`).
- Prefix non-exported top-level helper functions with an underscore.
  Example:

  ```ts
  function _doSomething(): void {} // <-- prefixed with _

  export function exportedFunction(): void {
    _doSomething();
  }
  ```

- Always name a React component's props just `Props`. Do not name props after
  the component, such as `MyComponentProps`.
- A function that turns one value into another must name both sides, either in
  the function name alone or in the receiver plus the function name. Start by
  asking what the receiver is:

  **Step 1: is the receiver the source or the target?** The receiver is the
  module, namespace, or object the function hangs off (`MapLayer` in
  `MapLayer.toGeoBinding`). A free function has no receiver at all.
  - The receiver **is the source** when the value being converted is a
    `MapLayer` and the receiver is `MapLayer`.
  - The receiver **is the target** when the value being produced is a
    `GeoBinding` and the receiver is `GeoBinding`.
  - The receiver is **neither** when it is a general grouping name that does
    not name either side, such as `MapUtils`, `Formatters`, or `DateHelpers`.

  **Step 2: pick the shape.** Only a receiver that names one of the two sides
  lets the name drop that half. A receiver that names neither side supplies
  nothing, so the function name must still spell out both halves, exactly as a
  free function does:

  | Shape                                 | Use when                           |
  | ------------------------------------- | ---------------------------------- |
  | `[Source].to[Target]`                 | Receiver is the source, converting |
  | `[Source].get[Target]`                | Receiver is the source, looking up |
  | `[Target].from[Source]`               | Receiver is the target             |
  | `[Receiver].make[Target]From[Source]` | Receiver is neither, new value     |
  | `[Receiver].get[Target]From[Source]`  | Receiver is neither, value inside  |
  | `make[Target]From[Source]`            | Free function, new value           |
  | `get[Target]From[Source]`             | Free function, value inside source |

  When the receiver names a side, the method takes the missing half from it and
  must never repeat it: `MapLayer.toGeoBinding(layer)`, not
  `MapLayer.mapLayerToGeoBinding(layer)` and not
  `MapLayer.resolveGeoBinding(layer)`. When the receiver names neither side, the
  full form is still required: `MapUtils.makeGeoBindingFromMapLayer(layer)`, not
  `MapUtils.toGeoBinding(layer)`, because `MapUtils` leaves the source unnamed.

  Free functions have no receiver, so they must spell out both halves, and they
  never use `To`: write `makeFeatureCollectionFromRows(rows)`, not
  `rowsToFeatureCollection(rows)` and not `toFeatureCollection(rows)`.

  Choose between `make`, `get`, and `to` by what the function does:
  - `make` constructs a new object or a value of a new type out of the source.
    `makeMapSpecFromLayerSpecs`, `makeFeatureCollectionFromRows`.
  - `get` returns something logically contained in the source, directly or
    indirectly: a nested value, a display label, a derived property, a
    filtered or looked-up subset. `getBoundsFromFeatureCollection`,
    `getFiniteNumberFromValue`, `MapLayer.getQueryableFields(layer)`.
  - `to` converts the whole receiver into another representation of itself.
    `MapLayer.toGeoBinding(layer)`, `Dataset.toCsv(dataset)`.

  `to` and `get` are equally valid on a receiver that names the source, so pick
  the one that describes the work: `to` implies conversion, `get` implies
  fetching, filtering, or looking up. Prefer `MapLayer.getFieldById(layer, id)`
  over `MapLayer.toFieldById(layer, id)`, because nothing is being converted.

  Never name a conversion `resolve...`. It names neither side, so the reader
  learns nothing about what went in or what comes out. The same goes for
  reaching for `compute...`, `build...`, or `create...` on a function that is
  really one of the shapes above: fewer prefixes, each carrying real
  information, beats a wide vocabulary of near-synonyms.

  This is bad:

  ```ts
  // Names neither side: what goes in, and what comes back?
  MapLayer.resolveGeoBinding(layer);
  // Free function using `To`, and the source is unnamed.
  toFeatureCollection({ rows, binding });
  // `MapUtils` is neither side, so the source is left unnamed.
  MapUtils.toGeoBinding(layer);
  // Near-synonym prefixes for the same kind of work.
  computeBounds(featureCollection);
  createMapSpec(layerSpecs);
  ```

  This is good:

  ```ts
  MapLayer.toGeoBinding(layer);
  MapLayer.getQueryableFields(layer);
  MapUtils.makeGeoBindingFromMapLayer(layer);
  makeFeatureCollectionFromRows({ rows, binding });
  getBoundsFromFeatureCollection(featureCollection);
  makeMapSpecFromLayerSpecs(layerSpecs);
  ```

  This rule covers exported functions that convert, derive, or look up a value.
  It does not rename an action (`syncMap`, `applyMapStyles`), a predicate
  (`isMapLayerQueryable`), or a constructor with no source (`makeEmpty`).

  Non-exported `_`-prefixed helpers do not need the verbose form, because their
  only callers are in the same file and can see the source: `_build...` is the
  right name for one that assembles a piece of a value (`_buildCircleRadius`,
  `_buildDropReports`). `_resolve...` is still never allowed. The ban on
  `resolve` is about the word carrying no information, which is just as true
  inside a file as across one, and `_build` says the same thing better. The
  exception is the promise sense of the word, where a function settles a
  pending promise (`_resolveCompletionWaiters`): that names an action, not a
  conversion.

- User-facing copy is the one conversion excluded from the shapes above. A
  function whose whole job is to produce a piece of copy is named after the
  copy it returns, with no prefix: `appLabel(app)`, `vizTypeLabel(vizType)`,
  `resourceTypeLabel(type)`. These live in `shared/copy/`, or in a `copy/`
  directory nested inside the one sub-system that uses them.

  **Before applying this exception, prove the function is copy.** Both tests
  below must pass. They are mechanical on purpose: "it produces text a user
  reads" is a judgement call, and every misfiling of a plain conversion has
  come from making that call generously.

  1. **Lingui or it is not copy.** Every string the function returns is
     produced by a Lingui macro in the function's own body: `` t`…` ``,
     `` msg`…` ``, or `i18n._(msg`…`)`. A function with no macro in it
     returns data, not copy, however user-facing the data eventually
     becomes. Copy is always translated, so an untranslated string is proof
     the function is something else.
  2. **It returns `string`, not a literal union.** The return type is
     `string`, or a record whose values are all `string`. A string-literal
     union return type (`AppType`, `ResourceType`, `"gis" | "dashboards"`)
     means the function returns a key the program branches on, not text a
     person reads. That is a conversion and it takes a conversion name.

  Fail either test and the function is an ordinary conversion: it takes one
  of the four shapes, and it does **not** go in a `copy/` directory. Feeding
  a copy function is not a qualification. "It exists only to produce the
  argument for `appLabel`, so it lives beside the copy that consumes it" is
  the rationalization to watch for; proximity to copy is not copy.

  A `copy/` directory contains copy functions and nothing else. A helper,
  lookup table, or type map that copy happens to call belongs with the rest
  of the sub-system's code, under its own conversion name.

  This is bad (no Lingui macro, and the return type is a literal union, so
  this is a conversion wearing a copy name in a copy directory):

  ```ts
  // src/components/permissions/ShareResourceModal/copy/appForResource.ts
  export function appForResource(type: ResourceType): AppType {
    return matchLiteral(type, {
      dashboard: "dashboards",
      dataset: "data_sources",
      map: "gis",
    } as const);
  }
  ```

  This is good:

  ```ts
  // .../ShareResourceModal/getAppTypeFromResourceType/getAppTypeFromResourceType.ts
  export function getAppTypeFromResourceType(type: ResourceType): AppType {
    return matchLiteral(type, {
      dashboard: "dashboards",
      dataset: "data_sources",
      map: "gis",
    } as const);
  }
  ```

  The absence of a prefix is the signal. A prefix would tell the reader that
  data is being converted, when what is really happening is that a string of
  translated text is being named, and the call site should read as that text
  where it is used. It also keeps copy call sites short in JSX, where they are
  usually inline inside other markup.

  This is bad:

  ```ts
  // Verbose, and reads like a data conversion rather than a label.
  <Text>{getAppLabelFromAppType(app)}</Text>
  ```

  This is good:

  ```ts
  <Text>{appLabel(app)}</Text>
  ```

  The exception is only for functions that return copy and nothing else. A
  function that takes copy as one input among several and returns data still
  follows the naming shapes above.

- Naming exceptions:
  - "E2E" should always stay fully uppercased or fully lowercased
    Examples: `e2eCreds` or `MyE2ETest`

## Types

- **Never** use `any`.
- **Never use `as unknown as T` unless the compiler genuinely cannot resolve
  the relationship.** Routing a value through `unknown` disables every
  assignability check between the two types, so the cast keeps compiling after
  the shapes drift apart and the mismatch surfaces at runtime instead.

  When you encounter an `as unknown as T`, remove it and see what the compiler
  says:
  - No error: leave it removed. The cast was noise.
  - An error: fix the underlying type _without_ casting. Usually the real
    problem is upstream, such as a parameter or field typed `unknown` that
    should carry a real type.
  - Only when no fix is possible because the code is already well-structured,
    fall back to a cast, and prefer the narrowest one that compiles (a single
    `as T` over `as unknown as T`). Add a comment saying why it is needed.

  The legitimate case is a type too complex for TypeScript to resolve safely,
  which in practice means complicated generics: a typed dotted path such as
  `Paths<TConfig>` cannot be satisfied by a runtime `string`.

  ```ts
  // Bad - the prop is typed `unknown`, so every use needs a cast
  type Props = { tooltipProps?: unknown };
  <Chart tooltipProps={tooltipProps as never} />;

  // Good - type the prop, and no cast is needed anywhere
  type Props = {
    tooltipProps?: ComponentProps<typeof Chart>["tooltipProps"];
  };
  <Chart tooltipProps={tooltipProps} />;
  ```

- Use `as const` for literals that never change.
- Use `type` instead of `interface`. **Only** use `interface` for OOP-style
  interfaces implemented by a class.
- Use `undefined` instead of `null`. Only use `null` when required by the API
  or library. Example: JSON in HTTP requests requires `null`; React requires `null`
  to be returned to skip renders.
- Use string literal unions instead of enums.
- Encapsulate data in composite types when a type, or parts of a type, need to
  be re-used.

### Widening a string literal union: let the compiler build the checklist

- This is the payoff of the string-literal-union rule above, not a separate
  habit: branch on the union exhaustively, with an exhaustive
  `Record<TUnion, X>` or `ts-pattern`'s `match(value).exhaustive()`, never a
  plain `switch`/`if` chain with no exhaustiveness check and never TypeScript's
  own `enum`. Only the exhaustive forms turn adding a variant into something
  the compiler verifies, rather than something a human has to audit by eye.
- When a new variant needs to reach every one of those call sites, **widen the
  union first, before writing a single new arm by hand.** The moment the union
  changes, every exhaustive `Record` and `match(...).exhaustive()` over it
  fails to compile. Run the type-checker and treat that list of errors as the
  complete, authoritative checklist of every place needing a new arm - not a
  hand-assembled one.
- Never substitute a grep across the repo for this. A search can miss a file
  that branches on the union through a re-exported alias, and it cannot tell
  you when you are *done* - only the type-checker reporting zero errors means
  every arm actually exists. Work through the compiler's error list one file
  at a time until it is clean; that is the whole verification, with no
  separate step to double-check you found everything.

  ```ts
  // Step 1: widen the union. Do this before touching any call site.
  type DatasetSourceType = "csv_file" | "google_sheets" | "postgres_table";

  // Step 2: run the type-checker, not a grep. It now reports every one of
  // these as a compile error, because each was exhaustive over the old union:
  const SOURCE_TYPE_ICONS: Record<DatasetSourceType, Icon> = {
    csv_file: IconFileSpreadsheet,
    google_sheets: IconTable,
    // missing `postgres_table` - a compiler error, not a silent gap
  };

  match(sourceType)
    .with("csv_file", () => {})
    .with("google_sheets", () => {})
    // missing `.with("postgres_table", ...)` - `.exhaustive()` fails to compile
    .exhaustive();

  // Step 3: work the compiler's error list file by file. Zero errors means
  // zero missing arms - that fact is proven, not merely believed.
  ```
- Do not create a new type if the type is never re-used. Reduce indirection.
  Example:

  ```ts
  // Bad - too much indirection and none of these types are exported or reused
  type FooParams = {
    name: string;
    age: number;
  };

  type FooReturn = {
    foo: string;
  };

  export function foo(params: FooParams): FooReturn {
    return something();
  }
  ```

  **THIS RULE DOES NOT APPLY TO PROPS**
  A React component's props should always be its own `type Props` even if it
  has only one property.

- If an object has >= 5 properties, extract to its own type for readability.
  An object with 4 or fewer properties stays inline.
  Example:

  ```ts
  // Bad - too many inline properties, difficult to read
  export function foo(params: {
    name: string;
    age: number;
    foo: string;
    bar: boolean;
    isAdmin: boolean;
  }): { foo: string } {
    return something();
  }

  // Good - large object extracted to its own type
  type FooParams = {
    name: string;
    age: number;
    foo: string;
    bar: boolean;
    isAdmin: boolean;
  };

  export function foo(params: FooParams): { foo: string } {
    return something();
  }
  ```

### When to explicitly annotate types

- Declare types for variables, functions, parameters, and return values at
  module boundaries and top-level declarations.
  - Avoid annotations for local variables inside a function.
  - Avoid annotations for nested arrow functions (e.g. inline callbacks).

  For example:

  ```ts
  // Good - explicit types for module boundaries, top-level declarations, and params
  export const myVar: MyType = foo();
  export function myFunc(myParam: string): MyReturnType {
    return foo();
  }

  // Bad - excessive typing
  export function MyComponent({ values }) {
    // <-- missing type in param
    const x: number = 3; // <-- local variable type declaration unnecessary

    // types in nested arrow function unnecessary
    const result = myArray.map((x: MyItem): string => {
      return foo();
    });
  }
  ```

## Functions

- Use default parameter values instead of null/undefined checks.
- Use RO-RO (Receive Object, Return Object) for passing and returning multiple
  parameters.
  - If there is only one parameter, do not wrap it in an object
  - If wrapping parameters in an object, name the arg `options` unless `params`
    or `config` are more appropriate in the context of the function.
  - If you use an object, use an inline type annotation. Only extract the object
    into a named type if it will be reused or has 5 or more properties.

    Examples:

    ```ts
    // Good - only a single argument, do not wrap in an object
    function foo(singleArg: string): void {}

    // Good - `options` object with 4 or fewer properties, so the type is
    // inline
    function bar(options: { name: string; age: number }): void {}

    // Good - parameters are reused so we extract to a type alias
    type Person = {
      name: string;
      title: string;
    };

    function doSomething(options: Person): void {}
    function doSomethingElse(options: Person): void {}
    ```

- Top-level functions should always use the `function` keyword. Nested functions
  (inside a function or as an object property) should always be arrow functions.

  Examples:

  ```ts
  // Good - `function` for top-level and arrow functions inside
  function MyComponent() {
    const onClick = () => {
      doSomething();
    }
    return <button onClick={onCLick}>Hello</button>
  }

  // Good - arrow function for object property
  const Utils = {
    sayHello: (person) => {
      return `Hello ${person.name}`;
    }
  };
  ```

- Declare local helper functions above the exported function that uses them. A
  file reads helpers first and its public entry point last, so anyone reading
  from the top meets a helper before the call that depends on it and never has
  to jump downward to find out what a call does. Types, constants, and a
  component's `Props` alias still come first, above the helpers.

  Function declarations hoist, so for `function` helpers this is a readability
  rule rather than a correctness one. For `const` arrow helpers it is also a
  correctness rule: using one above its declaration is a runtime TDZ error.

  Three cases are allowed to break the order: a file with several exports and
  no single entry point (keep each helper beside the export it serves), a
  helper shared by several exports (put it above the first of them), and
  mutual recursion (no order satisfies the rule).

  Examples:

  ```ts
  // Bad - the reader hits `_formatTotal` before it is declared
  export function formatInvoice(invoice: Invoice): string {
    return `${invoice.id}: ${_formatTotal(invoice)}`;
  }

  function _formatTotal(invoice: Invoice): string {
    return invoice.total.toFixed(2);
  }
  ```

  ```ts
  // Good - helpers first, the exported entry point last
  function _formatTotal(invoice: Invoice): string {
    return invoice.total.toFixed(2);
  }

  export function formatInvoice(invoice: Invoice): string {
    return `${invoice.id}: ${_formatTotal(invoice)}`;
  }
  ```

### Import/export declarations

- Type imports/exports always use the `type` keyword.

  ```ts
  import type { MyType } from "./foo";

  export type { MyType } from "./foo";
  ```

## File, Directory, and Module Conventions

- If a file has exactly one non-type, non-constant export (a function, class,
  enum, or module object), name the file exactly after that export. Type-only
  exports do not count, and neither do exported constants: a file may also
  export supporting constants and still take the name of its single main
  export. Name the file after what a reader would consider the main export (the
  function or the module object). For example, a file that exports `detectBias`,
  a supporting `MAX_BIAS_SCORE` constant, and some exported types should still be
  named `detectBias.ts`. (A file whose exports are _only_ constants follows the
  `*.constants.ts` rule below instead.)
- If a file intentionally exports a collection of helper or utility functions,
  name the file after the collection's shared purpose and suffix it with either
  `Helpers.ts` or `Utils.ts`.
- If a collection is more idiomatically called through a module or namespace,
  export only that module object or `@modules` module. Do not export the
  individual helper functions. Name the file exactly after the exported module
  object.
- In this codebase a **module** simply means an object that groups related
  functions (and any supporting constants) under a single named export, called
  as `MyModule.member(...)`. A module can be either a plain object literal or an
  `@avandar/modules` module created with `createModule(...)`. Which one to use
  depends **solely on whether the module needs state or mixins**, never on how
  many functions it groups:
  - Use a **plain object literal** for a stateless collection of related
    functions and constants. This is the default.

    ```ts
    export const DataVizFilters = {
      parseLocalFilterOptions: _parseLocalFilterOptions,
      localFilterToRecord: _localFilterToRecord,
    };
    ```

  - Use **`createModule(...)`** (from `@avandar/modules`) only when the module
    tracks state (and needs its generated getters/setters) or composes behavior
    via mixins. Do not reach for `createModule` merely to group stateless
    functions: a plain object is sufficient and lighter.

- When a module can not be encapsulated in a single file, create a directory
  to represent the module. Some examples of when a module should be a directory
  are: when a module has a `.test` file, has tightly-coupled helper functions,
  or has sub-components in separate files.

  The directory structure should be as follows:

  ```plaintext
  MyComponent
    | MyComponent.tsx
    | MyComponent.test.tsx
    | SubComponent.tsx
  ```

- **Never give a module its own directory until it has a second file.** A
  directory exists to bundle a unit's colocated siblings into one logical
  unit, so a `<Name>/` directory holding only `<Name>.<ext>` groups nothing
  while costing a redundant segment on every import
  (`.../useDrawerResize/useDrawerResize`). A standalone module stays flat
  beside its peers; create the directory at the moment a second co-named file
  (a `.test`, a `.module.css`, a `.types`, a sub-component) actually appears,
  and collapse the directory again if that sibling goes away. This applies to
  components, hooks, and plain `.ts` modules alike.

  Exceptions: 1) the directory also contains subdirectories, so it is a real
  grouping node; 2) a framework assigns the directory meaning, such as a route
  segment, so the path is not free to change. A category directory that groups
  by topic rather than by unit (`auth/useAuth.ts`) is not affected: its single
  child is not named after it.

  This is bad (each nested directory holds exactly one file):

  ```plaintext
  DataExplorerDrawer
    | DataExplorerDrawer.tsx
    | useDrawerResize
      | useDrawerResize.ts
    | QueryTabPanel
      | QueryTabPanel.tsx
  ```

  This is good (the lone files sit with their parent; only the unit that really
  has siblings keeps a directory):

  ```plaintext
  DataExplorerDrawer
    | DataExplorerDrawer.tsx
    | useDrawerResize.ts
    | QueryTabPanel.tsx
    | DrawerHeight
      | DrawerHeight.ts
      | DrawerHeight.test.ts
  ```

- **Never colocate route components with a `-` prefix under `src/routes/`.**
  TanStack Router drops any file or directory whose name starts with `-` from
  the route tree (`routeFileIgnorePrefix: "-"`), so a `-DisplayNameSection.tsx`
  sitting next to a route file is a hidden, non-route component. Do not use the
  ignore prefix to colocate a route's pieces. Keep the route file thin (only
  `createFileRoute` wiring a `component`) and move the view and its
  sub-components into `src/views/<Name>View/`, named without any `-` prefix.
  The route file imports and renders the view:

  ```ts
  // src/routes/_auth/$workspaceSlug/profile.tsx
  import { createFileRoute } from "@tanstack/react-router";
  import { ProfileView } from "@/views/ProfileView/ProfileView";

  export const Route = createFileRoute("/_auth/$workspaceSlug/profile")({
    component: ProfileView,
  });
  ```

- **Never name a file just `constants.ts` or `types.ts`.** Always qualify the
  file with what it represents:
  - Name it after the module or component it belongs to:
    `MyModule.constants.ts`, `MyComponent.types.ts`.
  - If the constants/types are more general than a single module, name the
    file after its parent directory. E.g. constants shared across the
    `csvParse/` directory live in `csvParse.constants.ts`.
  - If there is no meaningful parent module (e.g. constants for the whole
    app), pick an appropriate scope name such as `app.constants.ts`.

  This applies equally to `*.constants.ts` and `*.types.ts` (and their `.tsx`
  equivalents). A bare `constants.ts` or `types.ts` is never allowed.

- Never create barrel files. The only barrel files allowed are the `index.ts`
  files exporting the contents of our libraries in `packages/`.
- As soon as a file has another co-named file (e.g. `MyFile.tsx` and
  `MyFile.test.tsx`) then you must create an equally-named directory to
  couple them. E.g. `MyFile/MyFile.tsx` and `MyFile/MyFile.test.tsx`. The
  converse is the single-file directory rule above: remove the directory again
  once a unit is back to one file.

  **A directory couples only the one unit it is named after.** Judge each base
  name separately rather than judging the directory once. Being inside a
  `Foo/` directory looks like the rule is already satisfied for everything in
  it, and it is not: `Foo.ts` + `Foo.test.ts` are coupled by the directory and
  stay flat inside it, while every other co-named pair beside them is its own
  unit and needs its own directory.

  Two kinds of file legitimately stay flat next to those pairs: a lone file
  with no co-named sibling, and a `<Dir>.types.ts` / `<Dir>.constants.ts` that
  belongs to the directory as a whole rather than to any one unit in it. That
  second case is why a grouping directory may hold `<Dir>.types.ts` with no
  `<Dir>.ts` beside it at all.

  This is bad (six units share one directory, so its listing is a wall of
  near-duplicate base names):

  ```plaintext
  MapLayerSpatialQuery
    | MapLayerSpatialQuery.types.ts
    | MapLayerSpatialQuery.constants.ts
    | compileMapLayerSpatialQuery.ts
    | compileMapLayerSpatialQuery.test.ts
    | buildGeometryExpression.ts
    | buildGeometryExpression.test.ts
    | ...
  ```

  This is good (every co-named pair gets its own directory; the two
  directory-level files stay flat because they describe the group):

  ```plaintext
  MapLayerSpatialQuery
    | MapLayerSpatialQuery.types.ts
    | MapLayerSpatialQuery.constants.ts
    | compileMapLayerSpatialQuery
      | compileMapLayerSpatialQuery.ts
      | compileMapLayerSpatialQuery.test.ts
    | buildGeometryExpression
      | buildGeometryExpression.ts
      | buildGeometryExpression.test.ts
  ```

  And this is the mixed case, where the directory is named after one of its
  own units (`classifyLayerValues.ts` stays flat because the directory already
  couples it; its siblings do not):

  ```plaintext
  classifyLayerValues
    | classifyLayerValues.ts
    | classifyLayerValues.test.ts
    | makeJenksBreaks
      | makeJenksBreaks.ts
      | makeJenksBreaks.test.ts
    | normalizeLayerValue
      | normalizeLayerValue.ts
      | normalizeLayerValue.test.ts
  ```
- Never use namespace exports. Always use named exports.
  Bad: `export * from ...`.
  Good: `export { MyComponent } from ...`.
- All exported classes, objects, and functions must always have a docstring.

  ```ts
  /**
   * Docstring describing `foo`.
   *
   * @param options The options to pass.
   * @param options.name The name of the person
   * @param options.age The age of the person
   * @returns void
   */
  export function foo(options: { name: string; age: number }): void {}
  ```

- Type docstrings must say what the type is and what it is for: where its
  values come from, and what consumes them. Replace jargon with a plain
  explanation. If a term is official Avandar nomenclature, link to the doc
  that defines it. Explain each member of a union and any field whose meaning
  is not obvious from its name.

  ```ts
  // Bad: undefined terms, no purpose.
  /** A supported projection with authoritative identity. */

  // Good: says what it is, what it is for, and when it exists.
  /**
   * The query's prediction, made before it runs, of one column its `SELECT`
   * will output. Binding matches it to the real result column to decide
   * which column ID that column gets.
   */
  ```

- If an object is exported, its top-level methods should also have docstrings.

  ```ts
  /**
   * Docstring describing `MyObject`.
   */
  export const MyObject = {
    /**
     * Docstring describing the `hello` method.
     */
    hello: () => {
      return "hello, world";
    },
  };
  ```

- Put the docstring on the module's exported key, not on the underlying
  declaration, when a non-exported declaration is defined in the same file as
  the module that exports it. TypeScript intellisense does not carry a
  declaration's docstring across the assignment into a module object: it can see
  the type of `MyModule.myFunc` but does not know it is the same function as
  `_myFunc`, so a docstring on `_myFunc` never surfaces on `MyModule.myFunc`.

  This covers every kind of key, not just methods. A constant loses its
  docstring the same way, and a shorthand key (`{ MY_LIMIT }`) hides it exactly
  as an explicit one does.

  This is bad (neither docstring is visible at the call site):

  ```ts
  /** Smallest allowed value. */
  const MY_LIMIT = 10;

  /** What myFunc does. */
  function _myFunc() {
    implementation();
  }

  export const MyModule = {
    MY_LIMIT,
    myFunc: _myFunc,
  };
  ```

  This is good (hovering either member shows its docstring):

  ```ts
  const MY_LIMIT = 10;

  function _myFunc() {
    implementation();
  }

  export const MyModule = {
    /** Smallest allowed value. */
    MY_LIMIT,

    /** What myFunc does. */
    myFunc: _myFunc,
  };
  ```

  Exception: when the object is annotated with an interface or type that already
  documents its members (`const Store: BlobStore = { ... }`), the docstrings
  belong on that interface, which is the intellisense source for every
  implementation. Do not duplicate them on the object keys or the functions.

## Models (`shared/models`, `src/models`)

- Import the main model entry (`$/models/.../MyModel/MyModel.ts`), not
  `MyModel.types.ts`.
- Use the model namespace and dot notation for variants and related types. Do
  not import `MyModelRead`, `MyModelId`, or other symbols from `*.types.ts` in
  app, edge, or shared utility code.
- Default read shape: `MyModel.T` (same as `MyModel.T<"Read">`).
- Other exports on the namespace: `MyModel.Id`, `MyModel.SomeEnum`, and nested
  DTOs re-exported from the namespace (for example
  `ChatResponse.ChatGeneratedSql`).
- Exception: files inside the model folder (`*.types.ts`, parsers, modules)
  may import sibling type files as needed to define the namespace.

## Immutability

- Follow **input contravariance, output covariance**: widen inputs, narrow
  outputs.
- Wrap inputs at module boundaries as readonly so callers retain control of
  their data; return mutable types so callers retain control of what you give
  them.
- Locally, prefer mutable types. They are faster in V8 and immutability is
  not a dogmatic goal. Immutability is about establishing a clear contract
  at the boundary.

### When to use readonly wrappers

- Apply readonly wrappers to function parameters.
- Everywhere else, use mutable types (local variables, internal helpers,
  return types, intermediate values).
- Functions that intentionally mutate their input (e.g. `sortInPlace`,
  `assignDefaults`) are the exception: drop the readonly wrapper on the
  parameter they mutate. Name these functions so the mutation is obvious,
  and prefer returning `void` to signal the side effect.

```ts
// Good: readonly input, mutable locally, mutable output
export function getActiveUserNames(users: readonly User[]): string[] {
  const names: string[] = []; // local mutation is fine and faster
  users.forEach((user) => {
    if (user.active) {
      names.push(user.name);
    }
  });
  return names; // mutable return, caller owns it
}

// Good: mutable input because this is clearly a mutation function
export function sortInPlace(users: User[]): void {}

// Bad: readonly return restricts the caller for no reason
export function getRoles(user: Readonly<User>): readonly Role[] {}

// Bad: mutable input lets the function mutate the caller's data
export function getRoles(users: User[]): Role[] {}
```

### How to make a type readonly

| Kind   | Use                    |
| ------ | ---------------------- |
| Array  | `readonly T[]`         |
| Set    | `ReadonlySet<T>`       |
| Map    | `ReadonlyMap<K, V>`    |
| Object | `Readonly<T>`          |
| Record | `ReadonlyRecord<K, V>` |

For objects, prefer the `Readonly<T>` wrapper over annotating each property
with `readonly`. Use per-property `readonly` only when **some** properties
are readonly and others are not.

```ts
// Good: wrapper at the call site
export function render(props: Readonly<Props>) {}

// Good: per-property readonly when mixing
type Config = {
  readonly id: string; // immutable identity
  label: string; // mutable display field
};

// Bad: per-property readonly when all are readonly. Use Readonly<> instead.
type Props = {
  readonly name: string;
  readonly age: number;
};
```

### Type aliases stay mutable

Define type aliases as mutable. Apply `Readonly<T>` or `readonly` at the
function signature, not on the alias itself. A reusable type should not
impose immutability on every consumer.

```ts
// Good: mutable alias, readonly applied at the boundary
type User = { name: string; age: number };

export function greet(user: Readonly<User>) {}
export function increaseAge(user: User): void {
  user.age++;
} // intentional mutation
```

Only bake `readonly` into the alias itself when the type **must never**
be mutated anywhere. E.g. a frozen constant, a discriminated union of
immutable events, or a shared reference where mutation would be a bug.

```ts
// Good: type must always be immutable
type AuditLogEntry = Readonly<{
  timestamp: number;
  userId: string;
  action: string;
}>;
```

## React Code Style

- **One component per file.**
- Split up components into logical sub-components. Avoid monolithic components.
- **A top-level function that returns only a JSX block must be its own
  component, in its own file.** Two signals together make the gate:

  1. the function is declared at the top level of a component file, and
  2. its body is only a `return` of JSX (leading destructuring or trivial
     locals do not change this).

  Names like `_renderX`, `_getXContent`, or `_xSection` are the usual tell, but
  the name is not the rule; the shape is.

  When the function is used **exclusively** by the component whose file it
  lives in, that component becomes a **directory** and the new component goes
  inside it. Turning a component into a directory is how we express that a
  component is tightly coupled to its own exclusive descendants.

  ```txt
  DashboardCard.tsx                 →   DashboardCard/
                                          DashboardCard.tsx
                                          BadgeRow.tsx
  ```

  ```tsx
  // Bad: a render function pretending not to be a component.
  function _renderBadgeRow(
    options: Readonly<{ dashboard: Dashboard.T; i18n: I18n }>,
  ): ReactNode {
    return <Group gap="xs">…</Group>;
  }

  // Good: DashboardCard/BadgeRow.tsx
  export function BadgeRow({ dashboard }: Readonly<Props>): ReactNode {
    return <Group gap="xs">…</Group>;
  }
  ```

  Why it matters beyond tidiness: a render function cannot call hooks, so it
  has to receive everything a hook would have given it. The example above had
  to thread `i18n` through its options purely because a module-level helper
  cannot call `useLingui`. As a real component it calls `useLingui` itself and
  the prop disappears. The same applies to memoisation, state, and context: a
  render function makes them the caller's problem, and React cannot re-render
  it independently because it is not a component in the tree.

  A top-level function that returns a value other than JSX is not covered by
  this rule, and neither is a hook (`useX`), which returns data rather than a
  JSX block.
- Use our internal UI library in `src/lib/ui` or Mantine components.
- Do not build new core UI elements from scratch unless specifically asked to.
- Define functional components with the function keyword instead of arrow
  functions. Example:

  ```ts
  // Bad:
  const MyComponent = () => {};

  // Good:
  function MyComponent() {}
  ```

- Use ternaries for conditional rendering instead of short-circuited
  evaluations. For example:

  ```ts
  // Bad:
  <div>{someCondition && <MyComponent />}</div>

  // Good:
  <div>{someCondition ? <MyComponent /> : null}</div>
  ```

### Styling

- Use Mantine theme tokens and style prop shorthands (`c`, `mt`, `p`, `bg`,
  and so on).
- Use CSS Modules instead of inline `style={}` or `styles={}` props. Use an
  inline style only when the value has to be computed at runtime.
- Use `clsx` for conditional classes.
- Never use TailwindCSS. It is being removed.

## Data Fetching

- Use Zod for validation
- In React, use our internal `useQuery` and `useMutation` wrappers of Tanstack Query.

## Icons

- Use `@tabler/icons-react`

## Library-specific usage

### React-query

- Use our `useQuery` and `useMutation` wrappers from `@hooks` instead
  of importing from `@tanstack/react-query`
- When using `useMutation` (or any hooks that wrap it), call the non-async mutate
  function and set necessary `onSuccess` and `onError` handlers at the hook level.
  Do not call `mutateFunc.async()` unless strictly necessary, which is rare.

### Mantine

- Before using any Mantine component, check if we we have a wrapper in
  `src/lib/ui` or `packages/web/ui` that you can use instead.
- Use our `useForm` wrapper in `@avandar/ui/hooks` instead of using Mantine's
  `useForm` directly.

### Supabase-js

- Use `.throwOnError()` whenever possible instead of relying on destructuring
  the `{ error }` and then checking it in an `if`.
- Parameters that accept a Supabase admin client should always be named
  `supabaseAdminClient` instead of just `admin` or `adminClient`.
