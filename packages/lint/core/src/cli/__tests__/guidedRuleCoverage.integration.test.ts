import { expect, it } from "vitest";
import {
  collectGuidedCoverage as _collectCoverage,
  getCapabilityStates as _getStates,
  setConfiguredRule,
  VITEST_SOURCE,
  writeSource as _writeSource,
} from "./GuidedCoverageTestHelpers";
import { createSourceRepository } from "./SourceFixerTestHelpers";

/** A guided capability: catalog ID, capability and configured rule name. */
type GuidedCapability = readonly [string, string, string];

/** Capabilities every plain TS and JS module proves under the root config. */
const MODULE_CAPABILITIES: readonly GuidedCapability[] = [
  ["avlint-common-006", "long-functions", "avandar/function-length"],
  ["avlint-common-007", "soft-line-limit", "max-lines"],
  ["avlint-common-007", "hard-line-limit", "eslint-js/max-lines"],
  ["avlint-common-008", "vague-bindings", "avandar/identifier-names"],
  ["avlint-common-009", "collection-loops", "avandar/collection-loops"],
  ["avlint-common-009", "early-exit-loops", "avandar/early-exit-loops"],
  [
    "avlint-common-009",
    "length-bounded-loops",
    "avandar/require-imperative-reason",
  ],
  ["avlint-ts-020", "default-exports", "import/no-default-export"],
  ["avlint-ts-021", "handle-prefixed-declarations", "avandar/handler-names"],
  ["avlint-ts-022", "helpers-below-users", "avandar/helper-declaration-order"],
  ["avlint-ts-023", "function-expression-bindings", "func-style"],
  [
    "avlint-ts-032",
    "positional-parameters",
    "avandar/function-signature-shape",
  ],
  ["avlint-ts-041", "unconstrained-classes", "avandar/class-declarations"],
];
/** Capabilities only TypeScript modules prove under the root config. */
const TYPESCRIPT_CAPABILITIES: readonly GuidedCapability[] = [
  ["avlint-ts-024", "object-interfaces", "avandar/object-type-style"],
  ["avlint-ts-027", "string-enums", "avandar/prefer-string-union"],
  [
    "avlint-ts-029",
    "large-inline-object-types",
    "avandar/name-large-inline-object-type",
  ],
  ["avlint-ts-025", "explicit-any", "typescript/no-explicit-any"],
  ["avlint-ts-026", "double-assertions", "avandar/no-double-assertion"],
  [
    "avlint-ts-030",
    "missing-boundary-return-types",
    "typescript/explicit-module-boundary-types",
  ],
];
const COMPONENT_CAPABILITY: GuidedCapability = [
  "avlint-ts-033",
  "multiple-components",
  "react/no-multi-comp",
];
const TEST_CAPABILITY: GuidedCapability = [
  "avlint-common-010",
  "assertion-free-tests",
  "vitest/expect-expect",
];
function _getCapabilityPath(capability: string): string {
  return capability === COMPONENT_CAPABILITY[1]
    ? "src/reviewed.tsx"
    : capability === TEST_CAPABILITY[1]
      ? "src/reviewed.test.ts"
      : "src/reviewed.ts";
}

it("enforces every guided module capability for a TS module", async () => {
  const directory = createSourceRepository("ts");
  const report = await _collectCoverage({
    directory: directory,
    path: "src/reviewed.ts",
  });
  [...MODULE_CAPABILITIES, ...TYPESCRIPT_CAPABILITIES].forEach(
    ([ruleId, capability]) => {
      expect(
        _getStates({ report, ruleId, capability }),
        `${ruleId} ${capability}`,
      ).toEqual(["enforced"]);
    },
  );
  [COMPONENT_CAPABILITY, TEST_CAPABILITY].forEach(([ruleId, capability]) => {
    expect(_getStates({ report, ruleId, capability })).toEqual(["fallback"]);
  });
});

it("enforces JS-capable guided capabilities and skips TS-only rules for a JS module", async () => {
  const directory = createSourceRepository("js");
  const report = await _collectCoverage({
    directory: directory,
    path: "src/reviewed.js",
  });
  MODULE_CAPABILITIES.forEach(([ruleId, capability]) => {
    expect(
      _getStates({ report, ruleId, capability }),
      `${ruleId} ${capability}`,
    ).toEqual(["enforced"]);
  });
  TYPESCRIPT_CAPABILITIES.forEach(([ruleId]) => {
    expect(_getStates({ report, ruleId, capability: "all" })).toEqual([
      "not-applicable",
    ]);
  });
});

it.each(["tsx", "jsx"])(
  "enforces both component count and render helper capabilities in a %s file",
  async (extension) => {
    const directory = createSourceRepository(extension);
    const report = await _collectCoverage({
      directory: directory,
      path: `src/reviewed.${extension}`,
    });
    const [ruleId, capability] = COMPONENT_CAPABILITY;
    expect(_getStates({ report, ruleId, capability })).toEqual(["enforced"]);
    expect(
      _getStates({ report, ruleId, capability: "jsx-render-helpers" }),
    ).toEqual(["enforced"]);
    expect(report.summaries).toContainEqual(
      expect.objectContaining({ ruleId, state: "fallback" }),
    );
  },
);

it.each(["test.ts", "test.js"])(
  "enforces both Vitest assertion capabilities in a %s file",
  async (extension) => {
    const directory = createSourceRepository(extension);
    const path = `src/reviewed.${extension}`;
    _writeSource({ directory, path, source: VITEST_SOURCE });
    const report = await _collectCoverage({ directory, path });
    const [ruleId, capability] = TEST_CAPABILITY;
    expect(_getStates({ report, ruleId, capability })).toEqual(["enforced"]);
    expect(
      _getStates({ report, ruleId, capability: "closed-tautologies" }),
    ).toEqual(["enforced"]);
  },
);

it("keeps generic guided rules in fallback and TS/JS rules not applicable for Python", async () => {
  const directory = createSourceRepository("ts");
  const path = "src/reviewed.py";
  _writeSource({ directory, path, source: "VALUE = 1\n" });
  const report = await _collectCoverage({ directory, path });
  [
    "avlint-common-006",
    "avlint-common-007",
    "avlint-common-008",
    "avlint-common-009",
    "avlint-common-010",
  ].forEach((ruleId) => {
    expect(_getStates({ report, ruleId, capability: "all" })).toEqual([
      "fallback",
    ]);
  });
  [
    "avlint-ts-020",
    "avlint-ts-022",
    "avlint-ts-026",
    "avlint-ts-027",
    "avlint-ts-033",
    "avlint-ts-034",
    "avlint-ts-035",
    "avlint-ts-036",
    "avlint-ts-039",
    "avlint-ts-041",
  ].forEach((ruleId) => {
    expect(_getStates({ report, ruleId, capability: "all" })).toEqual([
      "not-applicable",
    ]);
  });
});

it.each([
  ...MODULE_CAPABILITIES,
  ...TYPESCRIPT_CAPABILITIES,
  COMPONENT_CAPABILITY,
  TEST_CAPABILITY,
])(
  "reports %s %s as fallback when %s is off",
  async (ruleId, capability, ruleName) => {
    const directory = createSourceRepository("ts");
    const path = _getCapabilityPath(capability);
    if (path !== "src/reviewed.ts") {
      _writeSource({
        directory,
        path,
        source: path.endsWith(".test.ts") ? VITEST_SOURCE : "export {};\n",
      });
    }
    setConfiguredRule({ directory, ruleName, value: "off" });
    const report = await _collectCoverage({ directory, path });
    expect(_getStates({ report, ruleId, capability })).toEqual(["fallback"]);
    expect(
      _getStates({ report, ruleId: "avlint-ts-001", capability: "if-body" }),
    ).toEqual(["enforced"]);
  },
);

it.each(["ts", "js"])(
  "proves comment and public-contract capabilities under the root config for %s",
  async (extension) => {
    const directory = createSourceRepository(extension);
    const path = `src/reviewed.${extension}`;
    const report = await _collectCoverage({ directory, path });
    [
      ["avlint-common-003", "comment-em-dashes"],
      ["avlint-common-004", "comment-width"],
      ["avlint-common-005", "local-public-exports"],
      ["avlint-ts-018", "detached-main-export-headers"],
    ].forEach(([ruleId, capability]) => {
      expect(
        _getStates({ report, ruleId: ruleId!, capability: capability! }),
      ).toEqual(["enforced"]);
    });
    expect(
      _getStates({
        report,
        ruleId: "avlint-ts-019",
        capability: extension === "ts" ? "static-exported-keys" : "all",
      }),
    ).toEqual([extension === "ts" ? "enforced" : "not-applicable"]);
  },
);

it("keeps the exact public-documentation capability in fallback when disabled", async () => {
  const directory = createSourceRepository("ts");
  setConfiguredRule({
    directory,
    ruleName: "avandar/public-documentation",
    value: "off",
  });
  const report = await _collectCoverage({ directory, path: "src/reviewed.ts" });
  expect(
    _getStates({
      report,
      ruleId: "avlint-common-005",
      capability: "local-public-exports",
    }),
  ).toEqual(["fallback"]);
});
