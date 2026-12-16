/* oxlint-disable import/extensions -- Node needs source extensions. */
import { basename } from "node:path";
import { makeHelperOrderWitnessFromSource } from "./makeHelperOrderWitnessFromSource.ts";
import type { Proof } from "./nativeSafeRules.types.ts";

const JS_SEED: string = '\nif (Boolean(1)) console.log("coverage");';
const BODY_COMMENT_SEED: string = `
function _avandarBodyCommentSeed() {
  /** Keep this ordinary. */
  console.log(1);
}
`;
const SHORT_COMMENT_SEED: string = `
/**
 * Describe this seed.
 */
const _avandarShortCommentSeed = 1;
`;
const MODULE_COMMENT_SEED: string = `
/** Describe the module member seed. */
function _avandarModuleCommentSeed() {}
export const _AvandarSeedCommentModule = {
  read: _avandarModuleCommentSeed,
};
`;
const TOP_FUNCTION_SEED: string = `
const _avandarTopDeclarationSeed = () => { console.log(1); return 1; };
_avandarTopDeclarationSeed();
`;
const NESTED_FUNCTION_SEED: string = `
function _avandarNestedDeclarationSeed() {
  function nestedSeed() { return 1; }
  return nestedSeed();
}
_avandarNestedDeclarationSeed();
`;
const PRIVATE_FUNCTION_SEED: string = `
function avandarPrivateHelperSeed() { return 1; }
export function _avandarPrivateCallerSeed() {
  return avandarPrivateHelperSeed();
}
`;
const MODULE_CONTEXT_SEED: string = "\nconst _avandarModuleContext = 1;\n";
const PROPS_ALIAS_SEED: string =
  "\ntype AvandarSeedCardProps = { count: number };\n";
const PROPS_COMPONENT_SEED: string = `
function AvandarSeedCard(props: AvandarSeedCardProps) {
  return <div>{!_avandarReadySeed && <span />}</div>;
}
`;
const JSX_SEED: string = `
function _avandarJsxSeed() {
  return <>{!_avandarReadySeed && <span />}</>;
}
`;
const UTILITY_SEEDS = [
  [
    "literal-property-map",
    `
[{ _avandarId: 1 }].map(function(row) { return row._avandarId; });
`,
  ],
  [
    "literal-property-equality",
    `
[{ _avandarId: 1 }].filter(function(row) { return row._avandarId === 1; });
`,
  ],
  [
    "fresh-data-object",
    `
function _avandarObjectSeed() {
  const result = { count: 0 };
  result.count = 1;
  return result;
}
`,
  ],
  [
    "optional-parameter-candidates",
    `
function _avandarCandidatesSeed(
  first: number | undefined,
  second: number | undefined,
) {
  const result: number[] = [];
  if (first !== undefined) {
    result.push(first);
  }
  if (second !== undefined) {
    result.push(second);
  }
  return result;
}
`,
  ],
] as const;
const TYPE_IMPORT_SEED: string =
  '\nimport { Stats as _AvandarSeedStats } from "node:fs";\nlet _avandarSeedStats: _AvandarSeedStats;\n';
const TYPE_EXPORT_SEED: string =
  "\ntype _AvandarSeedShape = { name: string };\nexport { _AvandarSeedShape };\n";
const LITERAL_SEED: string =
  '\nconst _avandarSeedLiteral = "coverage" as "coverage";\nconst _avandarSeedNumber: number = 1;\nconst _avandarSeedCopy = _avandarSeedNumber as number;\n';
const FUNCTION_LENGTH_SEED: string = `
function _avandarFunctionLengthSeed() {
${Array.from({ length: 46 }, (_value, index) => {
  return `  console.log(${index});`;
}).join("\n")}
}
`;
const IDENTIFIER_SEED: string = `
function _avandarIdentifierSeed() { const next = 1; return next; }
`;
const HANDLER_SEED: string = `
function _avandarHandlerSeed() { const handleClick = 1; return handleClick; }
`;
const LOOP_SEED: string = `
for (const _avandarLoopItem of [1]) { console.log(_avandarLoopItem); }
`;
const EARLY_EXIT_SEED: string = `
function _avandarEarlyExitSeed(items) {
  for (const item of items) { if (item) { return true; } }
  return false;
}
`;
const LENGTH_LOOP_SEED: string = `
let _avandarLengthIndex = 0;
while (_avandarLengthIndex < [1].length) { _avandarLengthIndex += 1; }
`;
const CLASS_SEED: string = "\nclass AvandarSeedRecord {}\n";
const DEFAULT_EXPORT_SEED: string = "\nexport default 1;\n";
const FUNCTION_STYLE_SEED: string = `
const _avandarFunctionStyleSeed = function () { return 1; };
`;
const SIGNATURE_SEED: string = `
function _avandarSignatureSeed(first, second) { return first + second; }
_avandarSignatureSeed(1, 2);
`;
const TEST_SEED: string = `
it("avandar seed", () => {});
test("avandar seed", () => {});
`;
// Arrow components without JSX keep the single-component props witness valid.
const COMPONENTS_SEED: string = `
const AvandarSeedPanel = () => { return null; };
const AvandarSeedBadge = () => { return null; };
`;
const INTERFACE_SEED: string =
  "\ninterface AvandarSeedInterface { name: string }\n";
const ANY_SEED: string = "\nlet _avandarAnySeed: any;\n";
const BOUNDARY_SEED: string = `
export function _avandarBoundarySeed(value: number) { return value; }
`;
const LINE_LIMIT_SEED: string = "\n".repeat(501);
// A second default export or one beside `export =` stops the whole file from
// linting, so sources that may already have one get no default witness.
const DEFAULT_EXPORT_PATTERN: RegExp =
  /\bexport\s+default\b|\bexport\s*=|\bexport\s*(?:type\s*)?\{[^}]*\bdefault\b/;
// Value import declarations, `import <clause> from "<module>"`. Type-only
// declarations bind nothing at runtime.
const IMPORT_DECLARATION_PATTERN: RegExp =
  /\bimport\s+(?!type\s)([^"';]*?)\s*\bfrom\s*["']([^"']+)["']/g;
const PLAYWRIGHT_MODULE_PATTERN: RegExp =
  /^(?:@playwright\/test|playwright\/.+)$/;
const TEST_FUNCTION_NAMES: readonly string[] = ["test", "it"];
const DEFAULT_EXPORT_RECOVERY: string =
  "Run fallback review for default exports. This file already has a default export, or mentions one in text, so no default-export witness can be added.";
const NON_VITEST_TEST_RECOVERY: string =
  "Run fallback review for assertion-free tests. This file binds `test` or `it` from a module other than Vitest, such as Playwright or a test fixture, and `vitest/expect-expect` checks only Vitest tests.";

/**
 * Whether one import clause binds a test function from a module other than
 * Vitest: `test` or `it` imported by name or bound as a local name, or a
 * default or namespace import from Playwright.
 */
function _bindsNonVitestTest({
  clause,
  module,
}: Readonly<{ clause: string; module: string }>): boolean {
  if (module === "vitest") {
    return false;
  }
  const namedList = clause.match(/\{([^}]*)\}/)?.[1] ?? "";
  const outerNames = clause
    .replace(/\{[^}]*\}/, "")
    .split(",")
    .map((part) => {
      return part.replace(/^\s*\*\s*as\s+/, "").trim();
    })
    .filter(Boolean);
  const namedBindings = namedList
    .split(",")
    .map((part) => {
      return part.trim();
    })
    .filter((part) => {
      return part.length > 0 && !/^type\s/.test(part);
    })
    .flatMap((part) => {
      return part.split(/\s+as\s+/);
    });
  return (
    [...outerNames, ...namedBindings].some((name) => {
      return TEST_FUNCTION_NAMES.includes(name.trim());
    }) ||
    (outerNames.length > 0 && PLAYWRIGHT_MODULE_PATTERN.test(module))
  );
}

function _bindsNonVitestTests(source: string): boolean {
  return [...source.matchAll(IMPORT_DECLARATION_PATTERN)].some((match) => {
    return _bindsNonVitestTest({ clause: match[1]!, module: match[2]! });
  });
}

/** Returns the recovery for each witness the source rules out. */
function _getSkippedWitnesses({
  path,
  source,
}: Readonly<{ path: string; source: string }>): Record<string, string> {
  const helperOrderRecovery = makeHelperOrderWitnessFromSource({
    path,
    source,
  }).recovery;
  return {
    ...(helperOrderRecovery
      ? { "helpers-below-users": helperOrderRecovery }
      : {}),
    ...(DEFAULT_EXPORT_PATTERN.test(source)
      ? { "default-exports": DEFAULT_EXPORT_RECOVERY }
      : {}),
    ...(_bindsNonVitestTests(source)
      ? { "assertion-free-tests": NON_VITEST_TEST_RECOVERY }
      : {}),
  };
}

/** Guided-rule witnesses that only TypeScript files can hold. */
const TYPESCRIPT_GUIDED_SECTIONS: ReadonlyArray<readonly [string, string]> = [
  ["static-exported-keys", "\nexport const avandarKeySeed = { count: 1 };\n"],
  ["object-interfaces", INTERFACE_SEED],
  ["string-enums", '\nenum AvandarSeedEnum { Value = "value" }\n'],
  ["large-inline-object-types", "\nlet _s: {a:1;b:2;c:3;d:4;e:5};\n"],
  ["explicit-any", ANY_SEED],
  ["missing-boundary-return-types", BOUNDARY_SEED],
];

/**
 * Witnesses for the guided rules. The trailing line-limit padding must stay
 * last, since Oxlint reports file length at the end of the file.
 */
function _getGuidedSeedSections({
  path,
  source,
}: Readonly<{ path: string; source: string }>): Array<
  readonly [string, string]
> {
  const skippedWitnesses = _getSkippedWitnesses({ path, source });
  const helperOrderSeed = makeHelperOrderWitnessFromSource({
    path,
    source,
  }).seed;
  const sections: Array<readonly [string, string]> = [
    ["comment-em-dashes", "\n// Avandar \u2014 coverage.\n"],
    ["comment-width", `\n// ${"a".repeat(78)}\n`],
    ["local-public-exports", "\nexport const avandarPublicSeed = 1;\n"],
    ["long-functions", FUNCTION_LENGTH_SEED],
    ["vague-bindings", IDENTIFIER_SEED],
    ["handle-prefixed-declarations", HANDLER_SEED],
    ["collection-loops", LOOP_SEED],
    ["early-exit-loops", EARLY_EXIT_SEED],
    ["length-bounded-loops", LENGTH_LOOP_SEED],
    ...(helperOrderSeed
      ? ([["helpers-below-users", helperOrderSeed]] as const)
      : []),
    ["unconstrained-classes", CLASS_SEED],
    ["default-exports", DEFAULT_EXPORT_SEED],
    ["function-expression-bindings", FUNCTION_STYLE_SEED],
    ["positional-parameters", SIGNATURE_SEED],
    ["assertion-free-tests", TEST_SEED],
    ...(/\.[jt]sx$/.test(path)
      ? ([["multiple-components", COMPONENTS_SEED]] as const)
      : []),
    ...(/\.[cm]?tsx?$/.test(path) ? TYPESCRIPT_GUIDED_SECTIONS : []),
    ["line-limits", LINE_LIMIT_SEED],
  ];
  return sections.filter(([capability]) => {
    return !(capability in skippedWitnesses);
  });
}

function _getSeedSections({
  path,
  source,
}: Readonly<{ path: string; source: string }>): Array<[string, string]> {
  // Keep the witness first. Only original AST module markers qualify.
  const sections: Array<readonly [string, string]> = [
    ["module-context", MODULE_CONTEXT_SEED],
    ...(/\.tsx$/.test(path)
      ? ([
          ["single-component-props", PROPS_ALIAS_SEED],
          ["boolean-jsx-children", PROPS_COMPONENT_SEED],
        ] as const)
      : []),
    ...UTILITY_SEEDS.filter(([capability]) => {
      return (
        capability !== "optional-parameter-candidates" || /\.tsx?$/.test(path)
      );
    }),
    ["if-body", JS_SEED],
    ["standalone-body-prose", BODY_COMMENT_SEED],
    ["short-prose-jsdoc", SHORT_COMMENT_SEED],
    ["direct-top-level-calls", TOP_FUNCTION_SEED],
    ["direct-nested-calls", NESTED_FUNCTION_SEED],
    ["private-direct-calls", PRIVATE_FUNCTION_SEED],
    ...(/\.[cm]?tsx?$/.test(path)
      ? ([
          ["type-imports", TYPE_IMPORT_SEED],
          ["type-exports", TYPE_EXPORT_SEED],
          ["literal-assertions", LITERAL_SEED],
          ["one-to-one-module-key", MODULE_COMMENT_SEED],
        ] as const)
      : []),
    ...(/\.jsx$/.test(path)
      ? ([["boolean-jsx-children", JSX_SEED]] as const)
      : []),
    ..._getGuidedSeedSections({ path, source }),
  ];
  return sections.map(([capability, seed]) => {
    return [capability, seed];
  });
}

function _getHeaderWitness({
  path,
  source,
  markerIndex,
}: Readonly<{ path: string; source: string; markerIndex: number }>): {
  originalSource: string;
  range: { start: number; end: number };
  mainExport: string;
} {
  const header = "\n/* Avandar file header witness. */\n\n";
  const leading =
    /^(?:\uFEFF)?(?:#![^\r\n\u2028\u2029]*)?/.exec(source)?.[0] ?? "";
  const hashbangLineEnding =
    /^\r\n|^[\n\r\u2028\u2029]/.exec(source.slice(leading.length))?.[0] ?? "";
  const prefix = leading + hashbangLineEnding;
  const start = Buffer.byteLength(prefix);
  const name = basename(path).replace(/(?:\.d)?\.[cm]?[jt]sx?$/, "");
  const hasPotentialExport = source.includes(name) || name === "default";
  const binding = `avandarCoverage${markerIndex}MainExport`;
  return {
    originalSource: prefix + header + source.slice(prefix.length),
    range: { start: start + 1, end: start + Buffer.byteLength(header) },
    mainExport: hasPotentialExport
      ? ""
      : `\nconst ${binding} = 1; export { ${binding} as ${JSON.stringify(name)} };\n`,
  };
}

/** Builds isolated, noncolliding native witness ranges for loadNativeProof. */
export function createNativeSeedFromSource({
  path,
  source,
}: Readonly<{ path: string; source: string }>): {
  seededSource: string;
  capabilityRanges: Proof["capabilityRanges"];
  skippedWitnesses: NonNullable<Proof["skippedWitnesses"]>;
} {
  let markerIndex = 0;
  while (
    source.includes(`avandarCoverage${markerIndex}`) ||
    source.includes(`AvandarCoverage${markerIndex}`)
  ) {
    markerIndex += 1;
  }
  const { originalSource, range, mainExport } = _getHeaderWitness({
    path,
    source,
    markerIndex,
  });
  let offset = Buffer.byteLength(originalSource);
  const capabilityRanges: Proof["capabilityRanges"] = {
    "detached-main-export-headers": range,
  };
  const seed = _getSeedSections({ path, source })
    .map(([capability, originalText]) => {
      const text = originalText
        .replaceAll("avandar", `avandarCoverage${markerIndex}`)
        .replaceAll("Avandar", `AvandarCoverage${markerIndex}`);
      const start = offset;
      const witness = capability === "line-limits" ? mainExport + text : text;
      offset += Buffer.byteLength(witness);
      capabilityRanges[capability] = { start, end: offset };
      return witness;
    })
    .join("");
  return {
    seededSource: originalSource + seed,
    capabilityRanges,
    skippedWitnesses: _getSkippedWitnesses({ path, source }),
  };
}
