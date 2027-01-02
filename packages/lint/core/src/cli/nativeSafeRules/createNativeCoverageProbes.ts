/* oxlint-disable import/extensions -- Node needs source extensions. */
import { resolve } from "node:path";
import { loadNativeProof } from "./loadNativeProof.ts";
import {
  CAPABILITIES,
  END_ANCHORED_RANGES,
  JSX_CAPABILITIES,
  JS_RULE_IDS,
  MINIMUM_DIAGNOSTIC_COUNTS,
  NATIVE_CODES,
  PINNED_LIMIT_TEXTS,
  SHAPE_LIMITED_RULE_IDS,
  UNCHECKED_CAPABILITIES,
  UNDIAGNOSED_RECOVERIES,
  UNPROVEN,
} from "./nativeSafeRules.constants.ts";
import type { CoverageProbe } from "../coverageHelpers.ts";
import type { Diagnostic, Proof, SeedKind } from "./nativeSafeRules.types.ts";

/** Inputs consumed by _getRecovery. */
type GetRecoveryOptions = {
  proof: Readonly<Proof>;
  hasSuppression: boolean;
  hasProvenContext: boolean;
  requiresOriginalModule: boolean;
  hasOriginalModule: boolean;
  capability: string;
  isDiagnosed: boolean;
};

function _getWitnessRange({
  proof,
  capability,
}: Readonly<{ proof: Readonly<Proof>; capability: string }>):
  | { start: number; end: number }
  | undefined {
  return proof.capabilityRanges[END_ANCHORED_RANGES[capability] ?? capability];
}

function _isSpanInRange({
  span,
  range,
  isEndAnchored,
}: Readonly<{
  span: Readonly<{ offset?: number; length?: number }> | undefined;
  range: Readonly<{ start: number; end: number }>;
  isEndAnchored: boolean;
}>): boolean {
  const offset = span?.offset;
  const length = span?.length;
  if (!Number.isSafeInteger(offset) || !Number.isSafeInteger(length)) {
    return false;
  }
  const end = offset! + length!;
  return isEndAnchored
    ? offset! >= 0 && length! >= 0 && end >= range.end - 1 && end <= range.end
    : offset! >= range.start && length! > 0 && end <= range.end;
}

function _hasPinnedText({
  diagnostic,
  capability,
}: Readonly<{
  diagnostic: Readonly<Diagnostic>;
  capability: string;
}>): boolean {
  const pinned = PINNED_LIMIT_TEXTS[capability];
  return !pinned || diagnostic[pinned.field]?.endsWith(pinned.suffix) === true;
}

function _hasDiagnostic({
  proof,
  capability,
  code,
  prefix,
}: Readonly<{
  proof: Readonly<Proof>;
  capability: string;
  code: string;
  prefix?: string;
}>): boolean {
  const range = _getWitnessRange({ proof, capability });
  const isEndAnchored = capability in END_ANCHORED_RANGES;
  if (
    !range ||
    !proof.directory ||
    !proof.mirrorPath ||
    proof.evidence.exitCode !== 1 ||
    !proof.evidence.operational
  ) {
    return false;
  }
  const matches = proof.diagnostics.filter((diagnostic) => {
    return (
      diagnostic.severity === "error" &&
      diagnostic.code === code &&
      (!prefix || diagnostic.message?.startsWith(prefix)) &&
      _hasPinnedText({ diagnostic, capability }) &&
      typeof diagnostic.filename === "string" &&
      diagnostic.filename.length > 0 &&
      resolve(proof.directory!, diagnostic.filename) === proof.mirrorPath &&
      diagnostic.labels?.some(({ span }) => {
        return _isSpanInRange({ span, range, isEndAnchored });
      }) === true
    );
  });
  return matches.length >= (MINIMUM_DIAGNOSTIC_COUNTS[capability] ?? 1);
}

function _hasOriginalModule(proof: Readonly<Proof>): boolean {
  return (
    proof.hasProvenPluginContext === true &&
    _hasDiagnostic({
      proof: proof,
      capability: "module-context",
      code: "avandar(module-context-witness)",
      prefix: "Module context:",
    })
  );
}

function _hasProvenRuleContext({
  proof,
  nativeRule,
  path,
}: Readonly<{
  proof: Readonly<Proof>;
  nativeRule: string;
  path: string;
}>): boolean {
  if (nativeRule === "eslint-js/max-len") {
    return proof.hasProvenCommentWidthContext === true;
  }
  if (nativeRule in NATIVE_CODES) {
    return true;
  }
  const isUtility = [
    "property-helper-callbacks",
    "optional-array-candidates",
  ].includes(nativeRule);
  const isExcludedUtility =
    /\/(?:packages\/shared\/utils|node_modules\/@avandar\/utils)\//.test(
      path.replaceAll("\\", "/"),
    );
  return (
    proof.hasProvenPluginContext === true && (!isUtility || !isExcludedUtility)
  );
}

function _getRecovery({
  proof,
  hasSuppression,
  hasProvenContext,
  requiresOriginalModule,
  hasOriginalModule,
  capability,
  isDiagnosed,
}: Readonly<GetRecoveryOptions>): string | undefined {
  const isMirrored = Boolean(proof.mirrorPath) && proof.evidence.operational;
  if (isMirrored && !_getWitnessRange({ proof, capability })) {
    return (
      proof.skippedWitnesses?.[capability] ??
      "Run fallback review for this file type. No native witness applies to it."
    );
  }
  const undiagnosedRecovery = UNDIAGNOSED_RECOVERIES[capability];
  if (isMirrored && !isDiagnosed && !hasSuppression && undiagnosedRecovery) {
    return undiagnosedRecovery;
  }
  return hasSuppression
    ? "Run fallback review for original suppression contexts. A tail seed cannot prove enforcement in disabled regions or lines, even after re-enable."
    : !hasProvenContext && proof.mirrorPath && proof.evidence.operational
      ? "Run fallback review for this plugin runtime context. Only the matching installed official Avandar implementation with supported registrations and original filename boundaries has proven mirrored applicability."
      : requiresOriginalModule &&
          !hasOriginalModule &&
          proof.mirrorPath &&
          proof.evidence.operational
        ? "Run fallback review. Exact early module context witness error evidence could not establish original module context. Enable the context witness at error severity and preserve an original AST import/export marker before retrying."
        : proof.evidence.recovery;
}

/**
 * Matches disables as Oxlint applies them: a built-in rule under its base name
 * with any plugin prefix, and a JavaScript plugin rule only by its exact name.
 */
function _isSuppressed({
  proof,
  nativeRule,
}: Readonly<{
  proof: Readonly<Proof>;
  nativeRule: string;
}>): boolean {
  const pluginRuleName = !(nativeRule in NATIVE_CODES)
    ? `avandar/${nativeRule}`
    : nativeRule.includes("/")
      ? nativeRule
      : undefined;
  return (
    proof.suppressedRuleNames?.some((name) => {
      return (
        name === "*" ||
        (pluginRuleName
          ? name === pluginRuleName
          : name.split("/").at(-1) === nativeRule)
      );
    }) === true
  );
}

const ORIGINAL_MODULE_RULES: readonly string[] = [
  "top-level-function-declarations",
  "nested-arrow-functions",
  "private-helper-prefix",
  "no-jsx-render-helper",
  "named-effect-callback",
  "no-tautological-test",
  "translated-display-copy",
  "no-translation-function-escape",
  "no-stateless-create-module",
  "static-ui-styles",
];

function _evaluateProofForCapability({
  proof,
  path,
  capabilityDefinition: [ruleId, capability, nativeRule],
}: Readonly<{
  proof: Readonly<Proof>;
  path: string;
  capabilityDefinition: (typeof CAPABILITIES)[number];
}>): ReturnType<CoverageProbe["prove"]> extends Promise<infer E> ? E : never {
  const hasOriginalModule = _hasOriginalModule(proof);
  const requiresOriginalModule = ORIGINAL_MODULE_RULES.includes(nativeRule);
  const isCustomRule = !(nativeRule in NATIVE_CODES);
  const code = isCustomRule
    ? `avandar(${nativeRule})`
    : NATIVE_CODES[nativeRule]!;
  const hasProvenContext = _hasProvenRuleContext({ proof, nativeRule, path });
  const hasSuppression = _isSuppressed({ proof, nativeRule });
  const diagnosed =
    !hasSuppression &&
    hasProvenContext &&
    (!requiresOriginalModule || hasOriginalModule) &&
    _hasDiagnostic({
      proof,
      capability,
      code,
      prefix: isCustomRule ? `${ruleId}:` : undefined,
    });
  return {
    ...proof.evidence,
    recovery: _getRecovery({
      proof,
      hasSuppression,
      hasProvenContext,
      requiresOriginalModule,
      hasOriginalModule,
      capability,
      isDiagnosed: diagnosed,
    }),
    enabled: diagnosed,
    diagnosticRuleIds: diagnosed ? [ruleId] : [],
  };
}

function _createProbe({
  capabilityDefinition,
  language,
  getProof,
}: Readonly<{
  capabilityDefinition: (typeof CAPABILITIES)[number];
  language: string;
  getProof: (
    options: Readonly<{ path: string; cwd: string; kind?: SeedKind }>,
  ) => Promise<Proof>;
}>): CoverageProbe {
  const [ruleId, capability] = capabilityDefinition;
  return {
    ruleId,
    language,
    capability,
    prove: async ({ path, cwd }) => {
      const kind =
        JSX_CAPABILITIES.includes(capability) && /\.[jt]sx$/.test(path)
          ? "jsx"
          : "standard";
      const proof = await getProof({ path, cwd, kind });
      return _evaluateProofForCapability({
        proof,
        path,
        capabilityDefinition,
      });
    },
  };
}

function _getLanguagesForRule(ruleId: string): string[] {
  return JS_RULE_IDS.includes(ruleId)
    ? ["typescript", "javascript"]
    : ["typescript"];
}

function _createUncheckedProbe({
  ruleId,
  language,
  capability,
  recovery,
}: Readonly<{
  ruleId: string;
  language: string;
  capability: string;
  recovery: string;
}>): CoverageProbe {
  return {
    ruleId,
    language,
    capability,
    prove: async () => {
      return { ...UNPROVEN, recovery };
    },
  };
}

function _createUncheckedProbes(): CoverageProbe[] {
  const shapeLimited = SHAPE_LIMITED_RULE_IDS.map((ruleId) => {
    return [
      ruleId,
      "unsupported-shapes",
      "Run fallback review for unsupported syntax shapes. No exact syntax classifier is installed.",
    ] as const;
  });
  return [...shapeLimited, ...UNCHECKED_CAPABILITIES].flatMap(
    ([ruleId, capability, recovery]) => {
      return _getLanguagesForRule(ruleId).map((language) => {
        return _createUncheckedProbe({
          ruleId,
          language,
          capability,
          recovery,
        });
      });
    },
  );
}

/**
 * Gives `runCli` real engine proofs for independently seeded safe fixes.
 * Exact reviewed paths retain root and nested config, ignore and project rules.
 */
export function createNativeCoverageProbes(): CoverageProbe[] {
  const getProof = loadNativeProof();
  const probes = CAPABILITIES.flatMap((capability) => {
    return _getLanguagesForRule(capability[0]).map((language) => {
      return _createProbe({
        capabilityDefinition: capability,
        language,
        getProof,
      });
    });
  });
  return [...probes, ..._createUncheckedProbes()];
}
