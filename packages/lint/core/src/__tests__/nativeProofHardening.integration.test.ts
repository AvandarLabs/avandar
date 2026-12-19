import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import {
  collectNativeCoverage as _coverage,
  createNativeRepository as _repository,
  directories,
} from "./nativeProof.fixtures";

it("accepts canonical pinned-engine diagnostics inside exact Unicode byte ranges", async () => {
  const result = await _coverage({ directory: _repository() });
  expect(result.status).toBe(0);
  expect(
    result.outcomes
      .filter((entry: { state: string }) => {
        return entry.state === "enforced";
      })
      .map((entry: { ruleId: string; capability: string }) => {
        return `${entry.ruleId}:${entry.capability}`;
      }),
  ).toEqual([
    "avlint-ts-001:if-body",
    "avlint-ts-003:type-imports",
    "avlint-ts-003:type-exports",
    "avlint-ts-004:literal-assertions",
    "avlint-common-001:standalone-body-prose",
    "avlint-common-002:short-prose-jsdoc",
    "avlint-ts-006:direct-top-level-calls",
    "avlint-ts-007:direct-nested-calls",
    "avlint-ts-008:private-direct-calls",
    "avlint-ts-009:one-to-one-module-key",
    "avlint-ts-010:single-component-props",
    "avlint-ts-011:boolean-jsx-children",
    "avlint-ts-012:literal-property-map",
    "avlint-ts-012:literal-property-equality",
    "avlint-ts-013:fresh-data-object",
    "avlint-ts-014:optional-parameter-candidates",
    "avlint-common-003:comment-em-dashes",
    "avlint-common-004:comment-width",
    "avlint-common-005:local-public-exports",
    "avlint-ts-018:detached-main-export-headers",
    "avlint-ts-019:static-exported-keys",
    "avlint-common-006:long-functions",
    "avlint-common-007:soft-line-limit",
    "avlint-common-007:hard-line-limit",
    "avlint-ts-020:default-exports",
    "avlint-common-008:vague-bindings",
    "avlint-ts-021:handle-prefixed-declarations",
    "avlint-ts-022:helpers-below-users",
    "avlint-ts-023:function-expression-bindings",
    "avlint-ts-024:object-interfaces",
    "avlint-ts-025:explicit-any",
    "avlint-ts-026:double-assertions",
    "avlint-ts-027:string-enums",
    "avlint-ts-029:large-inline-object-types",
    "avlint-ts-030:missing-boundary-return-types",
    "avlint-ts-032:positional-parameters",
    "avlint-common-009:collection-loops",
    "avlint-common-009:early-exit-loops",
    "avlint-common-009:length-bounded-loops",
    "avlint-ts-033:multiple-components",
    "avlint-ts-041:unconstrained-classes",
  ]);
});

/** Oxlint reports the 400-line limit as a zero-length span at end of file. */
it("rejects zero length labels except the end-of-file line limit anchor", async () => {
  const result = await _coverage({
    directory: _repository(
      "output.diagnostics.forEach(diagnostic => { diagnostic.labels.forEach(label => { label.span.length = 0; }); });",
    ),
  });
  expect(
    result.outcomes
      .filter((entry: { state: string }) => {
        return entry.state === "enforced";
      })
      .map((entry: { ruleId: string; capability: string }) => {
        return `${entry.ruleId}:${entry.capability}`;
      }),
  ).toEqual(["avlint-common-007:soft-line-limit"]);
});

it("does not own another invocation's temporary mirror", async () => {
  const owner = mkdtempSync(join(tmpdir(), "mirror-ownership-"));
  directories.push(owner);
  const record = join(owner, "unrelated.txt");
  const directory = _repository(`
    const unrelated = require("node:fs").mkdtempSync(${JSON.stringify(join(tmpdir(), "avandar-native-proof-unrelated-"))});
    require("node:fs").writeFileSync(${JSON.stringify(record)}, unrelated);
  `);
  try {
    expect((await _coverage({ directory: directory })).status).toBe(0);
    expect(readdirSync(readFileSync(record, "utf8"))).toEqual([]);
  } finally {
    rmSync(readFileSync(record, "utf8"), { recursive: true, force: true });
  }
});

it.each([
  [
    "sibling path",
    'output.diagnostics.forEach(diagnostic => { diagnostic.filename = "src/sibling.tsx"; });',
  ],
  [
    "original workspace path",
    `output.diagnostics.forEach(diagnostic => { diagnostic.filename = ORIGINAL_PATH; });`,
  ],
  [
    "missing path",
    "output.diagnostics.forEach(diagnostic => { delete diagnostic.filename; });",
  ],
  [
    "wrong canonical namespace",
    'output.diagnostics.forEach(diagnostic => { diagnostic.code = diagnostic.code.replace(/^[^(]+/, "lookalike"); });',
  ],
  [
    "original source labels",
    "output.diagnostics.forEach(diagnostic => { diagnostic.labels.forEach(label => { label.span.offset = 0; }); });",
  ],
  [
    "past final seed",
    "output.diagnostics.forEach(diagnostic => { diagnostic.labels.forEach(label => { label.span.offset = 1000000; }); });",
  ],
  [
    "range crossing label",
    "output.diagnostics.forEach(diagnostic => { diagnostic.labels.forEach(label => { label.span.length = 1000000; }); });",
  ],
  [
    "warning-only evidence",
    'output.diagnostics.forEach(diagnostic => { diagnostic.severity = "warning"; }); status = 0;',
  ],
  ["unexpected exit", "status = 2;"],
  ["unknown truncation envelope", "output.truncated = true;"],
  ["missing diagnostics schema", "delete output.diagnostics;"],
  ["malformed diagnostic", "output.diagnostics.push(null);"],
  [
    "runtime error beside rules",
    'output.diagnostics.push({ code: "oxlint", message: "Plugin runtime error", severity: "error", filename: "src/reviewed.tsx", labels: [] });',
  ],
])(
  "rejects %s from an otherwise real engine proof",
  async (_reason, transform) => {
    const directory = _repository(transform);
    const result = await _coverage({ directory: directory });
    expect(
      result.outcomes.filter((entry: { state: string }) => {
        return entry.state === "enforced";
      }),
    ).toEqual([]);
  },
);

it("does not credit the equality seed diagnostic to the map capability", async () => {
  const result = await _coverage({
    directory: _repository(`
    const utility = output.diagnostics.filter(diagnostic => diagnostic.code === "avandar(property-helper-callbacks)");
    const equality = utility.sort((first, second) => second.labels[0].span.offset - first.labels[0].span.offset)[0];
    if (!equality) throw new Error("Missing actual utility diagnostics");
    output.diagnostics = output.diagnostics.filter(diagnostic => diagnostic.code !== "avandar(property-helper-callbacks)" || diagnostic === equality);
  `),
  });
  expect(result.status).toBe(0);
  expect(result.outcomes).toContainEqual(
    expect.objectContaining({
      ruleId: "avlint-ts-012",
      capability: "literal-property-map",
      state: "fallback",
    }),
  );
  expect(result.outcomes).toContainEqual(
    expect.objectContaining({
      ruleId: "avlint-ts-012",
      capability: "literal-property-equality",
      state: "enforced",
    }),
  );
});
