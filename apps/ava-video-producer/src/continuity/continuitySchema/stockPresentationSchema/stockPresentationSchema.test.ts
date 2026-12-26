import assert from "node:assert/strict";
import test from "node:test";
import { NODE_TRAVERSAL_DEFAULT_INPUT } from "../../../stock/presets/NodeTraversal/NodeTraversal.fixtures";
import { PLAIN_DISSOLVE } from "../../__tests__/plainDissolve.fixtures";
import { continuitySchema } from "../continuitySchema";

const TRAVERSAL_REQUEST = {
  preset: "node-traversal",
  input: NODE_TRAVERSAL_DEFAULT_INPUT,
};

/** The two-diagram film, with its last beat's content changed. */
function _parseWithContent(change: Readonly<Record<string, unknown>>) {
  const plan = structuredClone(PLAIN_DISSOLVE);
  const last = plan.beats[plan.beats.length - 1];
  return continuitySchema.safeParse({
    ...plan,
    beats: [
      ...plan.beats.slice(0, -1),
      { ...last, content: { ...last.content, ...change } },
    ],
  });
}

test("a node-traversal beat keeps its deferred route summary", () => {
  const presentation = { routeSummary: "deferred" };
  const parsed = _parseWithContent({
    request: TRAVERSAL_REQUEST,
    presentation,
  });
  assert.ok(parsed.success, parsed.error?.message);
  const { content } = parsed.data.beats[parsed.data.beats.length - 1];
  assert.ok(content.kind === "stock");
  assert.deepEqual(content.presentation, presentation);
});

test("a beat without a presentation gains no field", () => {
  const parsed = _parseWithContent({ request: TRAVERSAL_REQUEST });
  assert.ok(parsed.success, parsed.error?.message);
  const { content } = parsed.data.beats[parsed.data.beats.length - 1];
  assert.equal("presentation" in content, false);
});

test("a presentation is refused on a preset without a route summary", () => {
  const parsed = _parseWithContent({
    presentation: { routeSummary: "deferred" },
  });
  assert.equal(parsed.success, false);
  assert.match(
    parsed.error.message,
    /Only a node-traversal diagram has a route summary to defer/u,
  );
});

test("a presentation names the summary's timing and nothing else", () => {
  const refused = [
    {},
    { routeSummary: "prefix" },
    { routeSummary: "hidden" },
    { routeSummary: "deferred", holdFrame: 62 },
  ];
  refused.forEach((presentation) => {
    const parsed = _parseWithContent({
      request: TRAVERSAL_REQUEST,
      presentation,
    });
    assert.equal(parsed.success, false, JSON.stringify(presentation));
    assert.ok(
      parsed.error.issues.every(({ path }) => {
        return path.includes("presentation");
      }),
      JSON.stringify(parsed.error.issues),
    );
  });
});
