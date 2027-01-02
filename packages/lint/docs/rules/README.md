# Avandar lint rule pages

Rule pages explain repairs that a one-line diagnostic cannot. A diagnostic
links here only when its repair branches. A rule with one obvious repair has
no page of its own, and its diagnostic is the whole contract.

## Diagnostic format

Every guided Avandar diagnostic is built by `buildDiagnosticMessage` from
`@avandar/lint/diagnostics` and reads as four parts in order:

1. the canonical catalog ID, such as `avlint-ts-017:`;
2. the violated requirement;
3. the exact local fact;
4. the immediate repair objective.

When the repair branches, the message ends with `See
packages/lint/docs/rules/<rule>.md.`. The path sits in the message because
Oxlint's `agent` output format never prints a rule's metadata URL. Rule
metadata still carries the full URL for formatters and editors that show it.
`packages/lint/core/src/__tests__/agentOutput.integration.test.ts` pins this
choice: on 100 repeated diagnostics the terse message with a path is about half
the size of a detailed message, while leaving the path to metadata hides it.

## Page contents

A rule page states, in this order:

- the rule name and catalog ID, and what it reports;
- an invalid and a valid example;
- each repair branch and how to choose between them;
- valid exceptions, and when a reasoned disable is the right repair.

## Pages

| Rule | Catalog ID |
| --- | --- |
| [Named effect callback](named-effect-callback.md) | avlint-ts-034 |
| [class-declarations](class-declarations.md) | avlint-ts-041 |
| [comment-punctuation](comment-punctuation.md) | avlint-common-003 |
| [component-props-name](component-props-name.md) | avlint-ts-010 |
| [early-exit-loops](early-exit-loops.md) | avlint-common-009 |
| [error-class-suffix](error-class-suffix.md) | avlint-ts-017 |
| [explicit-any](explicit-any.md) | avlint-ts-025 |
| [file-length](file-length.md) | avlint-common-007 |
| [function-length](function-length.md) | avlint-common-006 |
| [function-signature-shape](function-signature-shape.md) | avlint-ts-032 |
| [function-style](function-style.md) | avlint-ts-023 |
| [handler-names](handler-names.md) | avlint-ts-021 |
| [helper-declaration-order](helper-declaration-order.md) | avlint-ts-022 |
| [identifier-names](identifier-names.md) | avlint-common-008 |
| [imperative-syntax](imperative-syntax.md) | avlint-common-009 |
| [jsx-conditional-ternary](jsx-conditional-ternary.md) | avlint-ts-011 |
| [module-boundary-types](module-boundary-types.md) | avlint-ts-030 |
| [module-member-jsdoc](module-member-jsdoc.md) | avlint-ts-009 |
| [name-large-inline-object-type](name-large-inline-object-type.md) | avlint-ts-029 |
| [named-exports](named-exports.md) | avlint-ts-020 |
| [nested-arrow-function](nested-arrow-function.md) | avlint-ts-007 |
| [no-double-assertion](no-double-assertion.md) | avlint-ts-026 |
| [no-function-body-doc-comments](no-function-body-doc-comments.md) | avlint-common-001 |
| [object-type-style](object-type-style.md) | avlint-ts-024 |
| [no-jsx-render-helper](no-jsx-render-helper.md) | avlint-ts-033 |
| [no-stateless-create-module](no-stateless-create-module.md) | avlint-ts-036 |
| [no-tailwind-directives](no-tailwind-directives.md) | avlint-ts-039 |
| [no-tautological-test](no-tautological-test.md) | avlint-common-010 |
| [no-translation-function-escape](no-translation-function-escape.md) | avlint-ts-035 |
| [one-component-per-file](one-component-per-file.md) | avlint-ts-033 |
| [optional-array-candidates](optional-array-candidates.md) | avlint-ts-014 |
| [prefer-string-union](prefer-string-union.md) | avlint-ts-027 |
| [private-helper-prefix](private-helper-prefix.md) | avlint-ts-008 |
| [property-helper-callbacks](property-helper-callbacks.md) | avlint-ts-012 |
| [public-documentation](public-documentation.md) | avlint-common-005, avlint-ts-018, avlint-ts-019 |
| [require-imperative-reason](require-imperative-reason.md) | avlint-common-009 |
| [single-line-doc-comment](single-line-doc-comment.md) | avlint-common-002 |
| [straight-line-object-construction](straight-line-object-construction.md) | avlint-ts-013 |
| [static-ui-styles](static-ui-styles.md) | avlint-ts-039 |
| [test-assertions](test-assertions.md) | avlint-common-010 |
| [test-dom-environment-directive](test-dom-environment-directive.md) | avlint-ts-059 |
| [top-level-function-declaration](top-level-function-declaration.md) | avlint-ts-006 |
| [translated-display-copy](translated-display-copy.md) | avlint-ts-035 |

The `avandar/collection-loops` rule links to
[imperative-syntax](imperative-syntax.md).

## Built-in rule codes

Built-in Oxlint rules keep their own messages, which cannot link to a page.
Find the page for a built-in diagnostic by the code Oxlint prints before its
message, such as `eslint(max-lines)`:

| Printed code | Configured as | Page | Catalog ID |
| --- | --- | --- | --- |
| `eslint(max-lines)` | `max-lines` | [file-length](file-length.md) | avlint-common-007 |
| `eslint-js(max-lines)` | `eslint-js/max-lines` | [file-length](file-length.md) | avlint-common-007 |
| `import(no-default-export)` | `import/no-default-export` | [named-exports](named-exports.md) | avlint-ts-020 |
| `eslint(func-style)` | `func-style` | [function-style](function-style.md) | avlint-ts-023 |
| `typescript(no-explicit-any)` | `typescript/no-explicit-any` | [explicit-any](explicit-any.md) | avlint-ts-025 |
| `typescript(explicit-module-boundary-types)` | `typescript/explicit-module-boundary-types` | [module-boundary-types](module-boundary-types.md) | avlint-ts-030 |
| `react(no-multi-comp)` | `react/no-multi-comp` | [one-component-per-file](one-component-per-file.md) | avlint-ts-033 |
| `vitest(expect-expect)` | `vitest/expect-expect` | [test-assertions](test-assertions.md) | avlint-common-010 |

`avandar/require-disable-reason` lists each of these rules in its `ruleNames`
option, so disabling one needs a reason too.

## Rules without a page

### require-disable-reason

`avandar/require-disable-reason` (avlint-common-025) runs in both Oxlint and
Stylelint. It reports a disable directive that turns off an `avandar/*` rule
and, with `ruleNames`, the listed rules without a reason. A reason follows
` -- ` and must contain a letter or a digit, so an empty, whitespace-only or
punctuation-only reason is reported.

```ts
// Reported
// oxlint-disable-next-line avandar/error-class-suffix
export class Denied extends Error {}

// Expected
// oxlint-disable-next-line avandar/error-class-suffix -- Wire format name
export class Denied extends Error {}
```

```css
/* Reported */
/* stylelint-disable-next-line avandar/canonical-block-comments */

/* Expected */
/* stylelint-disable-next-line avandar/canonical-block-comments -- Vendor */
```

The rule checks `eslint-disable`, `oxlint-disable` and `stylelint-disable`,
with their `-line` and `-next-line` forms, in line or block comments. A reason
may continue across lines of a block comment. Without the `ruleNames` option,
disables that name no `avandar/*` rule, including a bare disable with no rule
list, are out of scope.
Review still judges whether a reason is truthful and sufficient.

The `ruleNames` option lists more rules whose disables need a reason, such as
built-in rules whose exceptions only a reviewer can judge:

```json
"avandar/require-disable-reason": [
  "error",
  { "ruleNames": ["typescript/no-explicit-any", "eslint-js/max-lines"] }
]
```

In Oxlint, a listed native rule also matches the aliases Oxlint resolves to
it: the bare rule name and the rule name under any plugin prefix, such as
`no-explicit-any` or `@typescript-eslint/no-explicit-any`. A JavaScript plugin
rule such as `eslint-js/max-lines`, and every Stylelint rule, matches only its
exact name. Stylelint takes the same option as a secondary option:
`[true, { "ruleNames": ["color-named"] }]`.

A disable that turns off `avandar/require-disable-reason` itself suppresses
its own report, as every engine applies the directive before the rule reports.
