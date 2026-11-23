import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { VideoThemeSnapshots } from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { getTraversalRouteSummaryLayout } from "../presets/NodeTraversal/getTraversalRouteSummaryLayout";
import { getPosedOrbitalBodyLabelSlot } from "../presets/OrbitalSystem/getPosedOrbitalBodyLabelSlot";
import { FitText } from "../primitives/FitText/FitText";
import { stockContracts } from "../registry/stockContracts";
import {
  PRESETS,
  CANVAS,
  getNetworkFamilySource as _source,
  getNetworkFamilyReport as _report,
  renderNetworkFamily as _render,
} from "./networkFamilySlots.fixtures";

test("traversal omits disabled route and absent detail while reserving its unrevealed caption", () => {
  const base = stockContracts["node-traversal"].defaultInput;
  const input = {
    ...base,
    showRouteLabel: false,
    nodes: base.nodes.map(({ detail: _detail, ...node }) => {
      return node;
    }),
  };
  const report = _report("node-traversal", input);
  assert.equal(report.ok, true);
  assert.ok(
    !Object.keys(report.layouts).some((id) => {
      return id === "header.route" || id.endsWith(".detail");
    }),
  );
  assert.equal(
    Object.keys(report.layouts).at(-1),
    "caption.aSelectedPathThroughAConnectedSystem",
  );
  const initial = _render("node-traversal", input, _source(), 0);
  assert.match(
    initial,
    /data-text-slot="caption.aSelectedPathThroughAConnectedSystem"/,
  );
  assert.deepEqual(
    [...initial.matchAll(/data-text-slot="([^"]+)"/g)].map((match) => {
      return match[1];
    }),
    Object.keys(report.layouts),
  );
});

test("every non-orbital generic glyph paints its reported baseline and anchor", () => {
  for (const preset of PRESETS.filter((id) => {
    return id !== "orbital-system";
  })) {
    const input = stockContracts[preset].defaultInput;
    const report = _report(preset, input);
    _assertReportedPositions(report, _render(preset, input));
  }
});
function _assertReportedPositions(
  report: ReturnType<typeof _report>,
  markup: string,
  poses: Readonly<Record<string, { x: number; y: number }>> = {},
) {
  for (const [slotId, measured] of Object.entries(report.layouts)) {
    assert.ok(measured.profile === "generic");
    const match = markup.match(
      new RegExp(
        `<text[^>]*data-text-slot="${slotId.replaceAll(".", "\\.")}"[^>]*>(.*?)</text>`,
      ),
    );
    assert.ok(match, slotId);
    const actual = [
      ...match[1].matchAll(/<tspan x="([^"]+)" y="([^"]+)"[^>]*>/g),
    ].map((span) => {
      return [Number(span[1]), Number(span[2])];
    });
    const expected = measured.layout.lines.flatMap((line) => {
      const offset =
        measured.slot.anchor === "middle"
          ? line.run.advance / 2
          : measured.slot.anchor === "end"
            ? line.run.advance
            : 0;
      return line.run.graphemes.map((glyph) => {
        return [
          measured.slot.x + (poses[slotId]?.x ?? 0) - offset + glyph.x,
          measured.slot.policy === "single-line"
            ? measured.slot.y + (poses[slotId]?.y ?? 0)
            : measured.slot.y +
              line.baseline -
              measured.layout.lines[0].baseline,
        ];
      });
    });
    assert.deepEqual(actual, expected, slotId);
  }
}

test("orbital intrinsic labels translate by frame pose without reflow or stale local bounds", () => {
  const input = stockContracts["orbital-system"].defaultInput;
  const report = _report("orbital-system", input);
  for (const frame of [0, 45, 120, 179]) {
    const poses = Object.fromEntries(
      input.bodies.map((body, index) => {
        const angle =
          (((((frame - body.phase) % 180) + 180) % 180) / 180) * Math.PI * 2;
        const rotation = (body.angle * Math.PI) / 180;
        const x = body.rx * Math.cos(angle);
        const y = body.ry * Math.sin(angle);
        return [
          `bodies.${index}.label`,
          {
            x: 480 + x * Math.cos(rotation) - y * Math.sin(rotation),
            y: 298 + x * Math.sin(rotation) + y * Math.cos(rotation),
          },
        ];
      }),
    );
    _assertReportedPositions(
      report,
      _render("orbital-system", input, _source(), frame),
      poses,
    );
  }
});

test("traversal route card wraps complete arrows with actual data face at fixed size", () => {
  const fixture = stockContracts["node-traversal"].fixtures.find((entry) => {
    return entry.id === "dense";
  });
  assert.ok(fixture);
  const input = {
    ...fixture.input,
    nodes: fixture.input.nodes.map((node, index) => {
      return {
        ...node,
        label: `MMMMMMM${index}`,
      };
    }),
  };
  const source = _source("jetbrainsMono");
  const report = _report("node-traversal", input, source);
  assert.equal(report.ok, true);
  const measured = report.layouts["header.route"];
  assert.ok(measured.profile === "generic");
  assert.equal(measured.slot.fontSize, 12);
  assert.equal(measured.slot.tokenPath, "text.graphic.data");
  assert.deepEqual(
    measured.layout.lines.map((line) => {
      return line.text;
    }),
    [
      "MMMMMMM0 → MMMMMMM1 → MMMMMMM2 → MMMMMMM3 →",
      "MMMMMMM4 → MMMMMMM5 → MMMMMMM6",
    ],
  );
  _assertReportedPositions(report, _render("node-traversal", input, source));
  const classic = VideoThemeSnapshots.toSource({
    snapshot: undefined,
    overrideIds: [],
  });
  const layout = getTraversalRouteSummaryLayout({
    input,
    theme: makeResolvedVideoThemeFromSource(classic),
    canvas: CANVAS,
  });
  assert.equal(layout.kind, "card");
  assert.equal(layout.x, 520);
  assert.equal(layout.width, 376);
});

test("posed orbital rectangles translate with their intrinsic labels", () => {
  const slot = _report(
    "orbital-system",
    stockContracts["orbital-system"].defaultInput,
  ).layouts["bodies.0.label"].slot;
  assert.ok(slot.policy === "single-line");
  const local = {
    ...slot,
    availableBounds: { x: -50, y: -40, width: 100, height: 50 },
  };
  const posed = getPosedOrbitalBodyLabelSlot(local, { x: 200, y: 300 });
  assert.deepEqual(posed.availableBounds, {
    x: 150,
    y: 260,
    width: 100,
    height: 50,
  });
  assert.equal(posed.x, local.x + 200);
  assert.equal(posed.y, local.y + 300);
  assert.deepEqual(local.availableBounds, {
    x: -50,
    y: -40,
    width: 100,
    height: 50,
  });
});

test("traversal heading clearance uses its selected Card outline instead of Pill styling", () => {
  const fixture = stockContracts["node-traversal"].fixtures.find((entry) => {
    return entry.id === "dense";
  });
  assert.ok(fixture);
  const input = {
    ...fixture.input,
    nodes: fixture.input.nodes.map((node, index) => {
      return {
        ...node,
        label: `MMMMMMM${index}`,
      };
    }),
  };
  const source = getScopedVideoThemeSource({
    outer: _source(),
    inner: {
      patches: [
        {
          components: {
            Card: { defaultProps: { strokeAlpha: 1 } },
            Pill: { defaultProps: { strokeAlpha: 0 } },
          },
        },
      ],
    },
  });
  const report = _report("node-traversal", input, source);
  assert.equal(report.ok, true);
  const slot = report.layouts["header.directedTraversal"].slot;
  assert.ok(slot.policy === "single-line" && slot.availableBounds);
  assert.equal(slot.availableBounds.x + slot.availableBounds.width, 519.5);
});

test("rough traversal Cards cannot certify neighboring generic heading clearance", () => {
  const fixture = stockContracts["node-traversal"].fixtures.find((entry) => {
    return entry.id === "dense";
  });
  assert.ok(fixture);
  const input = {
    ...fixture.input,
    nodes: fixture.input.nodes.map((node, index) => {
      return {
        ...node,
        label: `MMMMMMM${index}`,
      };
    }),
  };
  const source = getScopedVideoThemeSource({
    outer: _source(),
    inner: {
      patches: [
        {
          other: {
            video: {
              atomic: {
                roughness: { rough: 2 },
                randomness: { md: 2 },
                bowing: { md: 1 },
                seed: { md: 1 },
              },
              semantic: { sketch: { box: "$sketch.profile.rough" } },
            },
          },
        },
      ],
    },
  });
  const report = _report("node-traversal", input, source);
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "header.directedTraversal" &&
        issue.reason === "unsupported-geometry"
      );
    }),
  );
  assert.throws(() => {
    return _render("node-traversal", input, source);
  }, /header.directedTraversal.*unsupported-geometry/);
});

test("a generic fitted primitive annotates only an explicitly supplied slot identity", () => {
  const markup = renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source: _source(),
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
