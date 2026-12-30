import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { getTextPresentationFromRun } from "../../textMetrics/theme/getTextPresentationFromRun";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { VideoThemeSnapshots } from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { FitText } from "../primitives/FitText/FitText";
import { stockContracts } from "../registry/stockContracts";
import { StockGraphic } from "../StockGraphic/StockGraphic";
import { getRenderedTextFitReport } from "../textFit/getRenderedTextFitReport/getRenderedTextFitReport";
import { getNetworkFamilySource } from "./networkFamilySlots.fixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { StockRequest } from "../contracts/StockContract.types";
import type { StockTextRectangle } from "../contracts/stockTextLayout/stockTextLayout.types";

test("a generic fitted primitive annotates only an explicitly supplied slot identity", () => {
  const markup = renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source: getNetworkFamilySource(),
      element: "none",
      children: createElement(FitText, {
        text: "Route",
        fontSize: 12,
        width: 200,
        maxLines: 1,
        x: 0,
        y: 20,
      }),
    }),
  );
  assert.doesNotMatch(markup, /data-text-slot=/);
});

function _draw({
  request,
  source,
  frame,
}: Readonly<{
  request: StockRequest;
  source: VideoThemeSource;
  frame: number;
}>): string {
  return renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source,
      element: "none",
      children: createElement(StockGraphic, { ...request, frame }),
    }),
  );
}

function _getExpectedPose({
  body,
  frame,
}: Readonly<{
  body: (typeof stockContracts)["orbital-system"]["defaultInput"]["bodies"][number];
  frame: number;
}>): { x: number; y: number } {
  const angle =
    (((((frame - body.phase) % 180) + 180) % 180) / 180) * Math.PI * 2;
  const rotation = (body.angle * Math.PI) / 180;
  const x = body.rx * Math.cos(angle);
  const y = body.ry * Math.sin(angle);
  return {
    x: 480 + x * Math.cos(rotation) - y * Math.sin(rotation),
    y: 298 + x * Math.sin(rotation) + y * Math.cos(rotation) - 27,
  };
}

test("Orbital System paints the measured baseline at each authored orbital pose", () => {
  const input = stockContracts["orbital-system"].defaultInput;
  const request = { preset: "orbital-system", input } as const;
  const source = getNetworkFamilySource();
  [0, 45, 120, 179].forEach((frame) => {
    const report = getRenderedTextFitReport({
      request,
      outerSource: source,
      frames: [frame],
    });
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    const markup = _draw({ request, source, frame });
    input.bodies.forEach((body, index) => {
      const id = "bodies." + index + ".label";
      const layout = report.layouts[id];
      assert.ok(layout?.profile === "generic");
      const expected = _getExpectedPose({ body, frame });
      assert.equal(layout.slot.x, expected.x);
      assert.equal(layout.slot.y, expected.y);
      _assertMeasuredSpans({ layout, markup });
    });
  });
});

test("the JetBrains route summary reports its own card once and paints both arrow lines", () => {
  const preset = "node-traversal";
  const dense = stockContracts[preset].fixtures.find(({ id }) => {
    return id === "dense";
  });
  assert.ok(dense);
  const request = {
    preset,
    input: {
      ...dense.input,
      nodes: dense.input.nodes.map((node, index) => {
        return {
          ...node,
          label: "MMMMMMM" + index,
        };
      }),
    },
  } as const;
  const source = getNetworkFamilySource("jetbrainsMono");
  const bounds: Array<StockTextRectangle | undefined> = [];
  const report = getRenderedTextFitReport({
    request,
    outerSource: source,
    frames: [120],
    onSlot: (slot) => {
      if (slot.slotId === "header.route") {
        bounds.push(slot.availableBounds);
      }
    },
  });
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  const measured = report.layouts["header.route"];
  assert.ok(measured?.profile === "generic");
  assert.equal(measured.slot.role.fontId, "jetbrainsMono");
  assert.equal(measured.slot.fontSize, 12);
  assert.equal(measured.slot.tokenPath, "text.graphic.data");
  assert.deepEqual(bounds, [
    { x: 520.515625, y: 44.5, width: 374.96875, height: 59 },
  ]);
  assert.deepEqual(measured.slot.availableBounds, bounds[0]);
  const lines = [
    "MMMMMMM0 → MMMMMMM1 → MMMMMMM2 → MMMMMMM3 →",
    "MMMMMMM4 → MMMMMMM5 → MMMMMMM6",
  ];
  assert.deepEqual(
    measured.layout.lines.map(({ text }) => {
      return text;
    }),
    lines,
  );
  const markup = _draw({ request, source, frame: 120 });
  assert.ok(markup.includes('data-text-slot="header.route"'));
  // The dense walk is still traveling at f120, so only its traveled
  // prefix paints inside the card reserved from the full route above.
  const painted = markup.match(
    /data-text-slot="header\.route"[^>]*aria-label="([^"]*)"/u,
  )?.[1];
  assert.ok(painted, "painted route summary at f120");
  assert.ok(measured.slot.text.startsWith(painted));
  assert.ok(painted.length < measured.slot.text.length);
  const settledReport = getRenderedTextFitReport({
    request,
    outerSource: source,
    frames: [150],
  });
  assert.equal(settledReport.ok, true, JSON.stringify(settledReport.issues));
  const settled = settledReport.layouts["header.route"];
  assert.ok(settled?.profile === "generic");
  assert.deepEqual(
    settled.layout.lines.map(({ text }) => {
      return text;
    }),
    lines,
  );
  const settledMarkup = _draw({ request, source, frame: 150 });
  lines.forEach((line) => {
    return assert.ok(settledMarkup.includes(line));
  });
  _assertMeasuredSpans({ layout: settled, markup: settledMarkup });
  const classic = VideoThemeSnapshots.toSource({
    snapshot: undefined,
    overrideIds: [],
  });
  const classicMarkup = _draw({ request, source: classic, frame: 120 });
  assert.match(classicMarkup, /<rect x="520"[^>]*width="376"/u);
  assert.match(classicMarkup, /MMMMMMM0/u);
});

function _assertMeasuredSpans({
  layout,
  markup,
}: Readonly<{
  layout: Extract<
    ReturnType<typeof getRenderedTextFitReport>["layouts"][string],
    { profile: "generic" }
  >;
  markup: string;
}>): void {
  const { slot, style } = layout;
  const text = [
    ...markup.matchAll(
      /<text[^>]*data-text-slot="([^"]+)"[^>]*>(.*?)<\/text>/gu,
    ),
  ].find((match) => {
    return match[1] === slot.slotId;
  });
  assert.ok(text, slot.slotId);
  const actual = [
    ...text[2]!.matchAll(/<tspan x="([^"]+)" y="([^"]+)"[^>]*>/gu),
  ].map(([, x, y]) => {
    return [Number(x), Number(y)];
  });
  const firstBaseline = layout.layout.lines[0]!.baseline;
  const expected = layout.layout.lines.flatMap((line) => {
    const presentation = getTextPresentationFromRun({ style, run: line.run });
    const anchorOffset =
      slot.anchor === "middle"
        ? line.run.advance / 2
        : slot.anchor === "end"
          ? line.run.advance
          : 0;
    return presentation.spans.map(({ x, y }) => {
      return [
        slot.x - anchorOffset + x,
        slot.y + (line.baseline - firstBaseline) + y,
      ];
    });
  });
  assert.deepEqual(actual, expected, slot.slotId);
}

test("Node Traversal omits optional route and details but paints its frame-zero caption", () => {
  const preset = "node-traversal";
  const base = stockContracts[preset].defaultInput;
  const request = {
    preset,
    input: {
      ...base,
      showRouteLabel: false,
      nodes: base.nodes.map(({ detail: _detail, ...node }) => {
        return node;
      }),
    },
  } as const;
  const source = getNetworkFamilySource();
  const report = getRenderedTextFitReport({
    request,
    outerSource: source,
    frames: [0],
  });
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  const ids = Object.keys(report.layouts);
  const caption = "displayCopy.aSelectedPathThroughAConnectedSystem";
  assert.equal(ids.at(-1), caption);
  assert.ok(
    !ids.some((id) => {
      return id === "header.route" || id.endsWith(".detail");
    }),
  );
  const markup = _draw({ request, source, frame: 0 });
  assert.deepEqual(
    [...markup.matchAll(/data-text-slot="([^"]+)"/gu)].map((match) => {
      return match[1];
    }),
    ids,
  );
  Object.values(report.layouts).forEach((layout) => {
    assert.equal(layout.profile, "generic");
    _assertMeasuredSpans({ layout, markup });
  });
});

(["node-traversal", "radial-network", "plexus-field"] as const).forEach(
  (preset) => {
    test(`${preset} paints each reported glyph span at its measured position`, () => {
      const source = getNetworkFamilySource();
      const request = { preset };
      const frame = 150;
      const report = getRenderedTextFitReport({
        request,
        outerSource: source,
        frames: [frame],
      });
      assert.equal(report.ok, true, JSON.stringify(report.issues));
      const markup = _draw({ request, source, frame });
      Object.values(report.layouts).forEach((layout) => {
        assert.equal(layout.profile, "generic");
        _assertMeasuredSpans({ layout, markup });
      });
    });
  },
);
