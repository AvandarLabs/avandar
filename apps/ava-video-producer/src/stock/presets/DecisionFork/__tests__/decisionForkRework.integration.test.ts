import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { BUILT_IN_VIDEO_THEMES } from "../../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeProvider } from "../../../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { VideoThemeSnapshots } from "../../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { StockGraphic } from "../../../StockGraphic/StockGraphic";
import {
  DECISION_FORK_DEFAULT_INPUT,
  DECISION_FORK_DENSE_INPUT,
} from "../DecisionFork.fixtures";
import type { VideoThemePatch } from "../../../../videoTheme/videoTheme.types";

function _markerPosition(markup: string): number[] {
  const marker = markup.match(
    /data-marker-branch="[^"]+"[^>]*><circle cx="([^"]+)" cy="([^"]+)"/,
  );
  assert.ok(marker, "The single scenario marker must be present");
  return [Number(marker[1]), Number(marker[2])];
}

function _renderForkFrame({
  input,
  frame,
  patches = [],
}: Readonly<{
  input: typeof DECISION_FORK_DEFAULT_INPUT;
  frame: number;
  patches?: VideoThemePatch[];
}>): string {
  if (patches.length === 0) {
    return renderToStaticMarkup(
      createElement(StockGraphic, { preset: "decision-fork", frame, input }),
    );
  }
  const theme = VideoThemeSnapshots.fromLibrary({
    library: BUILT_IN_VIDEO_THEMES,
    themeId: "classic",
    patches,
  });
  const source = VideoThemeSnapshots.toSource({
    snapshot: theme,
    overrideIds: [],
  });
  return renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source,
      element: "none",
      children: createElement(StockGraphic, {
        preset: "decision-fork",
        frame,
        input,
      }),
    }),
  );
}

function _openingPaint(markup: string): string {
  // The disclosure label is invisible through the opening; its column is
  // disclosure geometry, not opening paint, so its x is normalized.
  return markup
    .replaceAll(/data-selected="(?:true|false)"/gu, 'data-selected="x"')
    .replaceAll(/data-marker-branch="[^"]+"/gu, 'data-marker-branch="x"')
    .replaceAll(/<text x="[^"]+" y="557"/gu, '<text x="0" y="557"');
}

function _gateMarkup({
  markup,
  branchId,
}: Readonly<{ markup: string; branchId: string }>): string {
  const gate = markup.match(
    new RegExp(
      `<g opacity="([^"]+)"[^>]*data-closed-gate="${branchId}"[^>]*>([^<]*(?:<path[^>]*/>|<path[^>]*></path>)[^<]*)</g>`,
      "u",
    ),
  );
  assert.ok(gate, `closed gate hook for ${branchId}`);
  return gate[0];
}

function _gateOpacity({
  markup,
  branchId,
}: Readonly<{ markup: string; branchId: string }>): number {
  const gate = _gateMarkup({ markup, branchId }).match(/<g opacity="([^"]+)"/u);
  assert.ok(gate);
  return Number(gate[1]);
}

function _pathPoints(d: string): Array<[number, number]> {
  const numbers = [...d.matchAll(/-?\d+(?:\.\d+)?/gu)].map((match) => {
    return Number(match[0]);
  });
  return numbers.flatMap((value, index) => {
    return index % 2 === 0
      ? [[value, numbers[index + 1]] as [number, number]]
      : [];
  });
}

function _tracePath(markup: string): string {
  const trace = markup.match(
    /data-route-trace="selected"[\s\S]*?\bd="([^"]+)"/u,
  );
  assert.ok(trace, "selected route trace hook");
  return trace[1];
}

function _pathLength(d: string): number {
  const points = _pathPoints(d);
  return points.slice(1).reduce((total, point, index) => {
    const previous = points[index];
    return total + Math.hypot(point[0] - previous[0], point[1] - previous[1]);
  }, 0);
}

test("the opening paint does not depend on the selected branch", () => {
  [31, 40, 50, 63].forEach((frame) => {
    const ready = _renderForkFrame({
      input: DECISION_FORK_DEFAULT_INPUT,
      frame,
    });
    const archive = _renderForkFrame({
      input: { ...DECISION_FORK_DEFAULT_INPUT, selectedBranchId: "archive" },
      frame,
    });
    assert.equal(
      _openingPaint(archive),
      _openingPaint(ready),
      `frame ${frame}`,
    );
  });
});

test("hidden outcomes stay absent through contact and appear at disclosure", () => {
  const input = { ...DECISION_FORK_DEFAULT_INPUT, showUnchosenOutcomes: false };
  const visible = _renderForkFrame({
    input: DECISION_FORK_DEFAULT_INPUT,
    frame: 40,
  });
  DECISION_FORK_DEFAULT_INPUT.branches.forEach((branch) => {
    assert.match(visible, new RegExp(branch.outcome, "u"));
  });
  [40, 72, 112].forEach((frame) => {
    const markup = _renderForkFrame({ input, frame });
    assert.doesNotMatch(markup, /Idea notebook|Review folder|Archive/u);
    assert.match(markup, /Ready to share/u);
  });
  const disclosed = _renderForkFrame({ input, frame: 113 });
  assert.match(disclosed, /Review folder/u);
  assert.doesNotMatch(disclosed, /Idea notebook/u);
  assert.equal(_gateOpacity({ markup: disclosed, branchId: "rough" }), 1);
  assert.equal(_gateOpacity({ markup: disclosed, branchId: "archive" }), 1);
});

test("unused gates close on one line by f72 while the marker rests", () => {
  const at72 = _renderForkFrame({
    input: DECISION_FORK_DEFAULT_INPUT,
    frame: 72,
  });
  assert.deepEqual(_markerPosition(at72), [480, 235]);
  const gateYs = ["rough", "archive"].map((branchId) => {
    const gate = _gateMarkup({ markup: at72, branchId: branchId });
    assert.equal(_gateOpacity({ markup: at72, branchId: branchId }), 1);
    assert.match(gate, /stroke-width="2(?:\.0+)?"/u);
    const bar = gate.match(/\bd="M(-?[\d.]+) (-?[\d.]+) L(-?[\d.]+) \2/u);
    assert.ok(bar, `horizontal gate bar for ${branchId}: ${gate}`);
    assert.ok(Math.abs(Number(bar[3]) - Number(bar[1])) >= 18, "gate span");
    return Number(bar[2]);
  });
  assert.equal(gateYs[0], gateYs[1]);
  assert.equal(_gateOpacity({ markup: at72, branchId: "ready" }), 0);
  const settled = _renderForkFrame({
    input: DECISION_FORK_DEFAULT_INPUT,
    frame: 100,
  });
  ["rough", "archive"].forEach((branchId) => {
    const rail = settled.match(
      new RegExp(
        `data-branch-route="${branchId}"[\\s\\S]*?\\bd="([^"]+)"`,
        "u",
      ),
    );
    assert.ok(rail, `base rail hook for ${branchId}`);
    const maxY = Math.max(
      ..._pathPoints(rail[1]).map((point) => {
        return point[1];
      }),
    );
    assert.ok(maxY <= gateYs[0] + 0.01, `no stub below the gate: ${maxY}`);
  });
});

test("the marker dwells beside the chosen condition and contacts at f112", () => {
  const dwell = [88, 90, 93].map((frame) => {
    return _markerPosition(
      _renderForkFrame({ input: DECISION_FORK_DEFAULT_INPUT, frame }),
    );
  });
  assert.deepEqual(dwell[1], dwell[0]);
  assert.deepEqual(dwell[2], dwell[0]);
  const before = _markerPosition(
    _renderForkFrame({ input: DECISION_FORK_DEFAULT_INPUT, frame: 111 }),
  );
  const contact = _markerPosition(
    _renderForkFrame({ input: DECISION_FORK_DEFAULT_INPUT, frame: 112 }),
  );
  assert.notDeepEqual(contact, before);
  assert.deepEqual(contact, [480, 400.5]);
  [140, 150].forEach((frame) => {
    assert.deepEqual(
      _markerPosition(
        _renderForkFrame({ input: DECISION_FORK_DEFAULT_INPUT, frame }),
      ),
      contact,
    );
  });
});

type _Rect = Readonly<{
  left: number;
  right: number;
  top: number;
  bottom: number;
}>;

function _pointRectDistance({
  x,
  y,
  rect,
}: Readonly<{ x: number; y: number; rect: _Rect }>): number {
  const dx = Math.max(rect.left - x, 0, x - rect.right);
  const dy = Math.max(rect.top - y, 0, y - rect.bottom);
  return Math.hypot(dx, dy);
}

test("the trace tip follows the marker clear of condition text and outcome cards", async () => {
  const { getDrawnStockPaintFromMarkup } =
    await import("../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup");
  const inputs = [
    DECISION_FORK_DEFAULT_INPUT,
    { ...DECISION_FORK_DEFAULT_INPUT, selectedBranchId: "archive" },
    DECISION_FORK_DENSE_INPUT,
  ];
  inputs.forEach((input) => {
    let previousLength = -1;
    for (let frame = 73; frame <= 112; frame += 1) {
      const markup = _renderForkFrame({ input, frame });
      const [mx, my] = _markerPosition(markup);
      const trace = _tracePath(markup);
      const tip = _pathPoints(trace).at(-1);
      assert.ok(tip, `trace tip f${frame}`);
      assert.ok(
        Math.hypot(tip[0] - mx, tip[1] - my) <= 1,
        `tip within 1 of marker f${frame}: ${tip} vs ${mx},${my}`,
      );
      const length = _pathLength(trace);
      assert.ok(
        length >= previousLength - 1e-9,
        `trace never shortens f${frame}`,
      );
      previousLength = length;
      const paint = getDrawnStockPaintFromMarkup(markup);
      input.branches.forEach((branch) => {
        paint.texts
          .filter((item) => {
            return item.ariaLabel === branch.condition;
          })
          .forEach((text) => {
            assert.ok(
              _pointRectDistance({ x: mx, y: my, rect: text }) - 13 >= 9.4,
              `marker clear of "${branch.condition}" f${frame}`,
            );
          });
      });
      paint.rects
        .filter((rect) => {
          return Math.abs(rect.top - 424) < 3 && rect.bottom - rect.top > 80;
        })
        .forEach((rect) => {
          assert.ok(
            _pointRectDistance({ x: mx, y: my, rect }) >= 22.4,
            `marker clear of outcome card f${frame}`,
          );
        });
    }
  });
});

test("the selection label sits near its column inside the canvas", async () => {
  const { getDrawnStockPaintFromMarkup } =
    await import("../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup");
  const label = "W".repeat(32);
  const input = {
    ...DECISION_FORK_DEFAULT_INPUT,
    selectedBranchId: "rough",
    selectionLabel: label,
  };
  const markup = _renderForkFrame({ input, frame: 150 });
  const paint = getDrawnStockPaintFromMarkup(markup);
  const texts = paint.texts.filter((item) => {
    return item.text === label;
  });
  assert.equal(texts.length, 1);
  assert.ok(
    texts[0].left >= 0 && texts[0].right <= 960,
    JSON.stringify(texts[0]),
  );
  const center = (texts[0].left + texts[0].right) / 2;
  assert.ok(
    Math.abs(center - 186.67) < Math.abs(center - 480),
    `center ${center}`,
  );
});
