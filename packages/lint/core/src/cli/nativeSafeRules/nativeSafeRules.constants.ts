import type { CoverageEvidence } from "../coverageHelpers.ts";

/** Exact seed capabilities used by native coverage probes. */
export const CAPABILITIES = [
  ["avlint-ts-001", "if-body", "curly"],
  ["avlint-ts-003", "type-imports", "consistent-type-imports"],
  ["avlint-ts-003", "type-exports", "consistent-type-exports"],
  ["avlint-ts-004", "literal-assertions", "prefer-as-const"],
  ["avlint-common-001", "standalone-body-prose", "function-body-line-comments"],
  ["avlint-common-002", "short-prose-jsdoc", "single-line-short-jsdoc"],
  [
    "avlint-ts-006",
    "direct-top-level-calls",
    "top-level-function-declarations",
  ],
  ["avlint-ts-007", "direct-nested-calls", "nested-arrow-functions"],
  ["avlint-ts-008", "private-direct-calls", "private-helper-prefix"],
  ["avlint-ts-009", "one-to-one-module-key", "export-key-jsdoc"],
  ["avlint-ts-010", "single-component-props", "component-props-name"],
  ["avlint-ts-011", "boolean-jsx-children", "jsx-conditional-ternary"],
  ["avlint-ts-012", "literal-property-map", "property-helper-callbacks"],
  ["avlint-ts-012", "literal-property-equality", "property-helper-callbacks"],
  ["avlint-ts-013", "fresh-data-object", "straight-line-object-construction"],
  [
    "avlint-ts-014",
    "optional-parameter-candidates",
    "optional-array-candidates",
  ],
  ["avlint-common-003", "comment-em-dashes", "no-comment-em-dash"],
  ["avlint-common-004", "comment-width", "eslint-js/max-len"],
  ["avlint-common-005", "local-public-exports", "public-documentation"],
  [
    "avlint-ts-018",
    "detached-main-export-headers",
    "no-main-export-file-header",
  ],
  ["avlint-ts-019", "static-exported-keys", "export-key-documentation"],
  ["avlint-common-006", "long-functions", "function-length"],
  ["avlint-common-007", "soft-line-limit", "max-lines"],
  ["avlint-common-007", "hard-line-limit", "eslint-js/max-lines"],
  ["avlint-common-008", "vague-bindings", "identifier-names"],
  ["avlint-common-009", "collection-loops", "collection-loops"],
  ["avlint-common-009", "early-exit-loops", "early-exit-loops"],
  ["avlint-common-009", "length-bounded-loops", "require-imperative-reason"],
  ["avlint-common-010", "assertion-free-tests", "expect-expect"],
  ["avlint-common-010", "closed-tautologies", "no-tautological-test"],
  ["avlint-ts-020", "default-exports", "no-default-export"],
  ["avlint-ts-021", "handle-prefixed-declarations", "handler-names"],
  ["avlint-ts-022", "helpers-below-users", "helper-declaration-order"],
  ["avlint-ts-023", "function-expression-bindings", "func-style"],
  ["avlint-ts-024", "object-interfaces", "object-type-style"],
  ["avlint-ts-027", "string-enums", "prefer-string-union"],
  [
    "avlint-ts-029",
    "large-inline-object-types",
    "name-large-inline-object-type",
  ],
  ["avlint-ts-025", "explicit-any", "no-explicit-any"],
  ["avlint-ts-026", "double-assertions", "no-double-assertion"],
  [
    "avlint-ts-030",
    "missing-boundary-return-types",
    "explicit-module-boundary-types",
  ],
  ["avlint-ts-032", "positional-parameters", "function-signature-shape"],
  ["avlint-ts-033", "multiple-components", "no-multi-comp"],
  ["avlint-ts-033", "jsx-render-helpers", "no-jsx-render-helper"],
  ["avlint-ts-034", "multiline-effects", "named-effect-callback"],
  ["avlint-ts-035", "jsx-display-text", "translated-display-copy"],
  ["avlint-ts-035", "jsx-display-props", "translated-display-copy"],
  ["avlint-ts-035", "notification-copy", "translated-display-copy"],
  [
    "avlint-ts-035",
    "translation-function-escape",
    "no-translation-function-escape",
  ],
  ["avlint-ts-036", "stateless-module-builders", "no-stateless-create-module"],
  ["avlint-ts-039", "static-style-objects", "static-ui-styles"],
  ["avlint-ts-039", "tailwind-class-tokens", "static-ui-styles"],
  ["avlint-ts-041", "unconstrained-classes", "class-declarations"],
] as const;
/**
 * Custom safe-fix capabilities whose fixers handle only some syntax shapes,
 * so other shapes stay in fallback review.
 */
export const SHAPE_LIMITED_RULE_IDS: readonly string[] = [
  "avlint-common-001",
  "avlint-common-002",
  "avlint-ts-006",
  "avlint-ts-007",
  "avlint-ts-008",
  "avlint-ts-009",
  "avlint-ts-010",
  "avlint-ts-011",
  "avlint-ts-012",
  "avlint-ts-013",
  "avlint-ts-014",
];
/**
 * Parts of a catalog requirement that no configured rule checks. Each stays
 * in fallback review with its recovery.
 */
export const UNCHECKED_CAPABILITIES = [
  [
    "avlint-common-004",
    "ignored-comment-width",
    "Run fallback review for comments on lines excluded by max-len options.",
  ],
  [
    "avlint-common-005",
    "dynamic-public-members",
    "Run fallback review for public members with dynamic names or owners.",
  ],
  [
    "avlint-common-005",
    "external-public-contracts",
    "Run fallback review for public contracts outside local ES export syntax.",
  ],
  [
    "avlint-ts-019",
    "opaque-key-owners",
    "Run fallback review for dynamic keys and owners outside the current file.",
  ],
  [
    "avlint-common-010",
    "unsupported-shapes",
    "Run fallback review for other assertion shapes and runners, including assertions whose meaning depends on runtime values.",
  ],
  [
    "avlint-ts-033",
    "unsupported-shapes",
    "Run fallback review for JSX helpers with mixed uses, branches or ambiguous component ownership.",
  ],
  [
    "avlint-ts-034",
    "unsupported-shapes",
    "Run fallback review for effects and callbacks outside direct resolved React useEffect calls.",
  ],
  [
    "avlint-ts-035",
    "unsupported-shapes",
    "Run fallback review for dynamic display copy, unresolved translators and other localization paths.",
  ],
  [
    "avlint-ts-036",
    "unsupported-shapes",
    "Run fallback review for ambiguous module captures, generated API use and external consumers.",
  ],
  [
    "avlint-ts-039",
    "unsupported-shapes",
    "Run fallback review for dynamic style objects, ambiguous class tokens and other rendering paths.",
  ],
] as const;
/**
 * File-length capabilities and the shared trailing witness that proves them.
 * Oxlint anchors file-length diagnostics at the end of the file, so the span
 * must end on the witness's last line, after the final newline or before it.
 * The 400-line diagnostic is a zero-length span there.
 */
export const END_ANCHORED_RANGES: Record<string, string> = {
  "soft-line-limit": "line-limits",
  "hard-line-limit": "line-limits",
};
/**
 * Text that pins each line-limit witness to its configured maximum. Oxlint's
 * `max-lines` puts the maximum in its help text and `eslint-js/max-lines` in
 * its message, so a raised or lowered maximum is not credited.
 */
export const PINNED_LIMIT_TEXTS: Record<
  string,
  { field: "help" | "message"; suffix: string }
> = {
  "comment-width": { field: "message", suffix: "Maximum allowed is 80." },
  "soft-line-limit": { field: "help", suffix: "Maximum allowed is 400." },
  "hard-line-limit": { field: "message", suffix: "Maximum allowed is 500." },
};
/**
 * Capabilities whose witness holds several violations that must each be
 * reported. Assertion-free tests seed both `it` and `test`, so a file that
 * binds either name to a non-Vitest runner, such as a Playwright spec, stays
 * in fallback.
 */
export const MINIMUM_DIAGNOSTIC_COUNTS: Record<string, number> = {
  "assertion-free-tests": 2,
};
/**
 * Recoveries for capabilities whose witness can go unreported for a reason
 * other than a disabled rule, such as a changed maximum or another test
 * runner.
 */
export const UNDIAGNOSED_RECOVERIES: Record<string, string> = {
  "soft-line-limit":
    "Run fallback review for file length. The configured soft maximum is not 400, or `max-lines` is off for this path.",
  "hard-line-limit":
    "Run fallback review for file length. The configured hard maximum is not 500, or `eslint-js/max-lines` is off for this path.",
  "assertion-free-tests":
    "Run fallback review for assertion-free tests. `vitest/expect-expect` runs only on `*.test.*` and `*.spec.*` files and checks only Vitest tests, so a Playwright spec stays in review. Enable it for this path if this file holds Vitest tests.",
  "closed-tautologies":
    "Run fallback review for closed tautologies. The rule requires a resolved original Vitest test binding and runs only on selected Vitest test files. Enable `avandar/no-tautological-test` for this path if it holds Vitest tests.",
  "helpers-below-users":
    "Run fallback review for helper order. This file uses its own name without exporting it, so the witness cannot give the file an entry point, or `avandar/helper-declaration-order` is off for this path.",
};
/** Capabilities whose native seeds support JavaScript. */
export const JS_RULE_IDS: readonly string[] = [
  "avlint-ts-001",
  "avlint-common-001",
  "avlint-common-002",
  "avlint-ts-006",
  "avlint-ts-007",
  "avlint-ts-008",
  "avlint-ts-011",
  "avlint-ts-012",
  "avlint-ts-013",
  "avlint-ts-014",
  "avlint-common-003",
  "avlint-common-005",
  "avlint-ts-018",
  "avlint-common-004",
  "avlint-common-006",
  "avlint-common-007",
  "avlint-common-008",
  "avlint-common-009",
  "avlint-common-010",
  "avlint-ts-020",
  "avlint-ts-021",
  "avlint-ts-022",
  "avlint-ts-023",
  "avlint-ts-032",
  "avlint-ts-033",
  "avlint-ts-034",
  "avlint-ts-035",
  "avlint-ts-039",
  "avlint-ts-041",
];
/** Native diagnostic codes indexed by their configured rule names. */
export const NATIVE_CODES: Record<string, string> = {
  curly: "eslint(curly)",
  "consistent-type-imports": "typescript(consistent-type-imports)",
  "consistent-type-exports": "typescript(consistent-type-exports)",
  "prefer-as-const": "typescript(prefer-as-const)",
  "max-lines": "eslint(max-lines)",
  "eslint-js/max-lines": "eslint-js(max-lines)",
  "eslint-js/max-len": "eslint-js(max-len)",
  "expect-expect": "vitest(expect-expect)",
  "no-default-export": "import(no-default-export)",
  "func-style": "eslint(func-style)",
  "no-explicit-any": "typescript(no-explicit-any)",
  "explicit-module-boundary-types":
    "typescript(explicit-module-boundary-types)",
  "no-multi-comp": "react(no-multi-comp)",
};
/** Neutral evidence used when a native capability has not been proven. */
export const UNPROVEN: CoverageEvidence = {
  available: false,
  enabled: false,
  included: false,
  operational: true,
  exitCode: 0,
  diagnosticRuleIds: [],
};

/** Capabilities requiring a separate JSX witness to preserve props evidence. */
export const JSX_CAPABILITIES: readonly string[] = [
  "jsx-render-helpers",
  "jsx-display-text",
  "jsx-display-props",
  "static-style-objects",
  "tailwind-class-tokens",
];
