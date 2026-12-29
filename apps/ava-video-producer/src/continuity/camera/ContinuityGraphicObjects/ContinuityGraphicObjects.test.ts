import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { stockRequestSchema } from "../../../stock/contracts/stockRequestSchema/stockRequestSchema";
import { NODE_TRAVERSAL_DEFAULT_INPUT } from "../../../stock/presets/NodeTraversal/NodeTraversal.fixtures";
import { StockGraphic } from "../../../stock/StockGraphic/StockGraphic";
import { ContinuityGraphicObjects } from "./ContinuityGraphicObjects";
import type { NodeTraversalInput } from "../../../stock/presets/NodeTraversal/NodeTraversal.schema";
import type { ContinuityBeat } from "../../continuitySchema/continuitySchema";

type StockContent = Extract<ContinuityBeat["content"], { kind: "stock" }>;

/** Stock frame 134 is where the default route reaches its last node. */
const CLOCK = { holdFrame: 0, releaseAt: 0 };
const BEFORE_LAST_DOCK = 157;
const AFTER_LAST_DOCK = 158;
const SUMMARY_PATTERN = /data-route-summary="([^"]*)" opacity="([^"]+)"/u;
const WHOLE_ROUTE = NODE_TRAVERSAL_DEFAULT_INPUT.route
  .map((index) => {
    return NODE_TRAVERSAL_DEFAULT_INPUT.nodes[index].label;
  })
  .join(" → ");

/** The preset's default walk, with some of its input changed. */
function _makeRequest(
  input: Readonly<Partial<NodeTraversalInput>> = {},
): StockContent["request"] {
  return stockRequestSchema.parse({
    preset: "node-traversal",
    input: { ...NODE_TRAVERSAL_DEFAULT_INPUT, ...input },
  });
}

function _draw({
  frame,
  ...content
}: Readonly<Partial<StockContent> & { frame: number }>): string {
  return renderToStaticMarkup(
    createElement(ContinuityGraphicObjects, {
      frame,
      content: {
        kind: "stock",
        settleFrame: 150,
        clock: CLOCK,
        request: _makeRequest(),
        ...content,
      },
    }),
  );
}

function _getSummary(markup: string) {
  const [, label, opacity] = markup.match(SUMMARY_PATTERN) ?? [];
  return label === undefined ? undefined : { label, opacity: Number(opacity) };
}

test("a deferred summary appears whole when the walk ends", () => {
  const presentation = { routeSummary: "deferred" as const };
  for (let frame = 0; frame <= BEFORE_LAST_DOCK; frame += 1) {
    assert.equal(
      _getSummary(_draw({ frame, presentation }))?.opacity,
      0,
      `f${frame}`,
    );
  }
  assert.deepEqual(
    _getSummary(_draw({ frame: AFTER_LAST_DOCK, presentation })),
    { label: WHOLE_ROUTE, opacity: 1 },
  );
});

test("a deferred summary changes nothing but the summary", () => {
  const withoutSummary = (markup: string) => {
    return markup.replace(/<g data-route-summary=.*?<\/g>/u, "");
  };
  [0, 60, BEFORE_LAST_DOCK, AFTER_LAST_DOCK, 190].forEach((frame) => {
    assert.equal(
      withoutSummary(
        _draw({ frame, presentation: { routeSummary: "deferred" } }),
      ),
      withoutSummary(_draw({ frame })),
      `f${frame}`,
    );
  });
});

test("a beat without a presentation draws the stock graphic as it is", () => {
  [0, 60, 120, AFTER_LAST_DOCK].forEach((frame) => {
    assert.equal(
      _draw({ frame }),
      renderToStaticMarkup(
        createElement(StockGraphic, {
          preset: "node-traversal",
          input: NODE_TRAVERSAL_DEFAULT_INPUT,
          frame: Math.min(150, frame * 0.85),
          width: 960,
          height: 600,
        }),
      ),
      `f${frame}`,
    );
  });
});

test("a request that hides its summary still draws none", () => {
  const markup = _draw({
    frame: AFTER_LAST_DOCK,
    presentation: { routeSummary: "deferred" },
    request: _makeRequest({ showRouteLabel: false }),
  });
  assert.equal(_getSummary(markup), undefined);
});

test("a deferred summary waits while an object leaves", () => {
  const opacities = [BEFORE_LAST_DOCK, AFTER_LAST_DOCK].map((frame) => {
    const markup = _draw({
      frame,
      presentation: { routeSummary: "deferred" },
      flight: {
        at: 20,
        duration: 300,
        dx: 80,
        dy: 0,
        rect: { x: 0, y: 500, width: 40, height: 40 },
      },
    });
    return [...markup.matchAll(new RegExp(SUMMARY_PATTERN, "gu"))].map(
      ([, , opacity]) => {
        return Number(opacity);
      },
    );
  });
  assert.ok(opacities[0].length > 1, "the picture and its leaving part");
  assert.deepEqual([...new Set(opacities[0])], [0]);
  assert.deepEqual([...new Set(opacities[1])], [1]);
});
