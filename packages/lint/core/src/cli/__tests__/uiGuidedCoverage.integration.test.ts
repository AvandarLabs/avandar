import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import {
  collectGuidedCoverage,
  getCapabilityStates,
  setConfiguredRule,
  VITEST_SOURCE,
  writeSource,
} from "./GuidedCoverageTestHelpers";
import { createSourceRepository } from "./SourceFixerTestHelpers";
import type { CoverageReport } from "../coverageHelpers";

/** Independent expected catalog identity, capability and engine rule. */
type Capability = readonly [string, string, string];

const EFFECT: Capability = [
  "avlint-ts-034",
  "multiline-effects",
  "avandar/named-effect-callback",
];
const MODULE: Capability = [
  "avlint-ts-036",
  "stateless-module-builders",
  "avandar/no-stateless-create-module",
];
const ASSERTION: Capability = [
  "avlint-common-010",
  "assertion-free-tests",
  "vitest/expect-expect",
];
const TAUTOLOGY: Capability = [
  "avlint-common-010",
  "closed-tautologies",
  "avandar/no-tautological-test",
];

const COPY: readonly Capability[] = [
  ["avlint-ts-035", "notification-copy", "avandar/translated-display-copy"],
  [
    "avlint-ts-035",
    "translation-function-escape",
    "avandar/no-translation-function-escape",
  ],
];
const JSX: readonly Capability[] = [
  ["avlint-ts-033", "multiple-components", "react/no-multi-comp"],
  ["avlint-ts-033", "jsx-render-helpers", "avandar/no-jsx-render-helper"],
  ["avlint-ts-035", "jsx-display-text", "avandar/translated-display-copy"],
  ["avlint-ts-035", "jsx-display-props", "avandar/translated-display-copy"],
  ["avlint-ts-039", "static-style-objects", "avandar/static-ui-styles"],
  ["avlint-ts-039", "tailwind-class-tokens", "avandar/static-ui-styles"],
];
const CAPABILITIES = [EFFECT, MODULE, ASSERTION, TAUTOLOGY, ...COPY, ...JSX];
const TSX_CAPABILITIES = [EFFECT, MODULE, ...COPY, ...JSX];
const MATRIX: ReadonlyArray<readonly [string, readonly Capability[]]> = [
  ["tsx", TSX_CAPABILITIES],
  ["jsx", [EFFECT, ...COPY, ...JSX]],
  ["ts", [EFFECT, MODULE, ...COPY]],
  ["js", [EFFECT, ...COPY]],
  ["test.ts", [EFFECT, MODULE, ASSERTION, TAUTOLOGY]],
  ["test.js", [EFFECT, ASSERTION, TAUTOLOGY]],
];

function _expectCapability({
  report,
  definition: [ruleId, capability],
  state,
}: Readonly<{
  report: CoverageReport;
  definition: Capability;
  state: string;
}>): void {
  expect(
    getCapabilityStates({ report, ruleId, capability }),
    capability,
  ).toEqual([state]);
}

function _assertUnique(report: CoverageReport): void {
  const keys = report.outcomes.map(({ path, language, ruleId, capability }) => {
    return JSON.stringify([path, language, ruleId, capability]);
  });
  expect(new Set(keys).size).toBe(keys.length);
}

function _createRepository(extension: string): string {
  const directory = createSourceRepository(extension);
  if (extension.startsWith("test.")) {
    writeSource({
      directory,
      path: `src/reviewed.${extension}`,
      source: VITEST_SOURCE,
    });
  }
  return directory;
}

it.each(MATRIX)(
  "proves only applicable capabilities for %s at error severity",
  async (extension, selected) => {
    const directory = _createRepository(extension);
    const path = `src/reviewed.${extension}`;
    const report = await collectGuidedCoverage({ directory, path });
    CAPABILITIES.forEach((definition) => {
      if (definition[0] === "avlint-ts-036" && /jsx?$/.test(extension)) {
        expect(
          getCapabilityStates({
            report,
            ruleId: definition[0],
            capability: "all",
          }),
        ).toEqual(["not-applicable"]);
      } else {
        _expectCapability({
          report,
          definition,
          state: selected.includes(definition) ? "enforced" : "fallback",
        });
      }
    });
    _assertUnique(report);
    [
      ...new Set(
        CAPABILITIES.map(([ruleId]) => {
          return ruleId;
        }),
      ),
    ].forEach((ruleId) => {
      if (ruleId !== "avlint-ts-036" || !/jsx?$/.test(extension)) {
        expect(
          getCapabilityStates({
            report,
            ruleId,
            capability: "unsupported-shapes",
          }),
        ).toEqual(["fallback"]);
      }
    });
    if (extension === "tsx") {
      expect(
        getCapabilityStates({
          report,
          ruleId: "avlint-ts-010",
          capability: "single-component-props",
        }),
      ).toEqual(["enforced"]);
    }
  },
);

it.each(
  MATRIX.flatMap(([extension, selected]) => {
    const ruleNames = [
      ...new Set(
        selected.map((definition) => {
          return definition[2];
        }),
      ),
    ];
    return ruleNames.flatMap((ruleName) => {
      return ["off", "warn"].map((value) => {
        return { extension, selected, ruleName, value };
      });
    });
  }),
)(
  "keeps sibling enforcement for $extension when $ruleName is $value",
  async ({ extension, selected, ruleName, value }) => {
    const directory = _createRepository(extension);
    setConfiguredRule({ directory, ruleName, value });
    const report = await collectGuidedCoverage({
      directory,
      path: `src/reviewed.${extension}`,
    });
    selected.forEach((definition) => {
      _expectCapability({
        report,
        definition,
        state: definition[2] === ruleName ? "fallback" : "enforced",
      });
    });
    _assertUnique(report);
  },
);

it.each([
  ["src/reviewed.gen.tsx", "export {};\n"],
  ["src/reviewed.tsx", "const marker = 'export {};';\n"],
  ["src/reviewed.tsx", "/* import React from 'react'; */\n"],
])("does not infer module evidence from %s with %j", async (path, source) => {
  const directory = createSourceRepository("tsx");
  writeSource({ directory, path, source });
  const report = await collectGuidedCoverage({ directory, path });
  CAPABILITIES.filter((definition) => {
    return definition[2].startsWith("avandar/");
  }).forEach((definition) => {
    _expectCapability({ report, definition, state: "fallback" });
  });
});

it("does not prove an ignored JSX path", async () => {
  const directory = createSourceRepository("tsx");
  writeFileSync(
    join(directory, ".gitignore"),
    "node_modules/\nsrc/reviewed.tsx\n",
  );
  const report = await collectGuidedCoverage({
    directory,
    path: "src/reviewed.tsx",
  });
  CAPABILITIES.forEach((definition) => {
    _expectCapability({ report, definition, state: "fallback" });
  });
});

it.each([
  'export {};\n// import { test } from "vitest";\n',
  "export {};\nconst marker = \"import { it } from 'vitest'\";\n",
  'import type { test } from "vitest";\n',
  'import { type it } from "vitest";\n',
  'import { it } from "vitest";\nimport { test as e2e } from "./fixtures";\n',
])(
  "keeps tautologies in fallback without an unambiguous original Vitest binding: %j",
  async (source) => {
    const directory = createSourceRepository("test.ts");
    const path = "src/reviewed.test.ts";
    writeSource({ directory, path, source });
    const report = await collectGuidedCoverage({ directory, path });
    _expectCapability({ report, definition: TAUTOLOGY, state: "fallback" });
  },
);

it("chooses a new marker when original Unicode text contains both witness spellings", async () => {
  const directory = createSourceRepository("tsx");
  const path = "src/reviewed.tsx";
  writeSource({
    directory,
    path,
    source:
      'export {};\nconst avandarCoverage0 = "😀 AvandarCoverage1";\nconsume(avandarCoverage0);\n',
  });
  const report = await collectGuidedCoverage({ directory, path });
  TSX_CAPABILITIES.forEach((definition) => {
    _expectCapability({ report, definition, state: "enforced" });
  });
});

it.each([
  [
    "custom region followed by re-enable",
    "export {};\n/* oxlint-disable avandar/no-jsx-render-helper -- Test exception */\nfunction helper() { return <i />; }\nfunction Card() { return <>{helper()}</>; }\n/* oxlint-enable avandar/no-jsx-render-helper */\n",
    ["jsx-render-helpers"],
  ],
  [
    "native region followed by re-enable",
    "export {};\n/* oxlint-disable react/no-multi-comp -- Test exception */\nconst Card = () => null;\nconst Panel = () => null;\n/* oxlint-enable react/no-multi-comp */\n",
    ["multiple-components"],
  ],
  [
    "custom line suppression",
    'export {};\n// oxlint-disable-next-line avandar/static-ui-styles -- Test exception\nconst content = <div style={{color: "red"}} />;\n',
    ["static-style-objects", "tailwind-class-tokens"],
  ],
  [
    "blanket region followed by re-enable",
    '/* oxlint-disable */\nexport {};\nconst content = <div style={{color: "red"}} />;\n/* oxlint-enable */\n',
    TSX_CAPABILITIES.map(([, capability]) => {
      return capability;
    }),
  ],
] as const)(
  "keeps only affected JSX capabilities in fallback for %s",
  async (_case, source, suppressed) => {
    const directory = createSourceRepository("tsx");
    const path = "src/reviewed.tsx";
    writeSource({ directory, path, source });
    const report = await collectGuidedCoverage({ directory, path });
    TSX_CAPABILITIES.forEach((definition) => {
      _expectCapability({
        report,
        definition,
        state: (suppressed as readonly string[]).includes(definition[1])
          ? "fallback"
          : "enforced",
      });
    });
  },
);
