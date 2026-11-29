import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { getTextPresentationFromRun } from "../../textMetrics/theme/getTextPresentationFromRun";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { VideoThemeSnapshots } from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { SourceRow } from "../graphics-data/SourceMerge/SourceRow";
import { stockContracts } from "../registry/stockContracts";
import {
  PRESETS,
  getDataFlowSource as _source,
  getDataFlowReport as _report,
  renderDataFlow as _render,
} from "./dataFlowSlots.fixtures";

test("source kind rejects actual chip outline clearance rather than its stale forty pixel budget", () => {
  const input = stockContracts["source-merge"].defaultInput;
  const content = { ...input, sources: [{ ...input.sources[0], kind: "WWW" }] };
  const source = getScopedVideoThemeSource({
    outer: _source(),
    inner: {
      patches: [
        {
          components: {
            SourceMerge: {
              defaultProps: { chipStrokeWidth: 16, chipStrokeAlpha: 1 },
            },
          },
        },
      ],
    },
  });
  const report = _report("source-merge", content, source);
  assert.equal(report.ok, false);
  assert.equal(report.issues[0].slotId, "sources.0.kind");
  assert.equal(report.issues[0].reason, "word-overflow");
  assert.throws(() => {
    return _render("source-merge", content, source);
  }, /sources\.0\.kind/);
});

test("generic data flow text rejects unverified rough box geometry", () => {
  const source = getScopedVideoThemeSource({
    outer: _source(),
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: {
                sketch: {
                  box: { roughness: 2, bowing: 2, seed: 1, randomness: 1 },
                },
              },
            },
          },
        },
      ],
    },
  });
  for (const preset of PRESETS.filter((candidate) => {
    return candidate !== "packet-stream";
  })) {
    const report = _report(preset, stockContracts[preset].defaultInput, source);
    assert.equal(report.ok, false);
    assert.ok(
      report.issues.some((issue) => {
        return issue.reason === "unsupported-geometry";
      }),
    );
    assert.throws(() => {
      return _render(preset, stockContracts[preset].defaultInput, source);
    }, /unsupported-geometry/);
  }
});

test("every generic raw text glyph uses its reported source and anchored baseline", () => {
  for (const preset of PRESETS) {
    const input = stockContracts[preset].defaultInput;
    const report = _report(preset, input);
    const markup = _render(preset, input);
    for (const [slotId, value] of Object.entries(report.layouts)) {
      assert.equal(value.profile, "generic");
      if (value.profile !== "generic") {
        continue;
      }
      const expression = new RegExp(
        `<text[^>]*data-text-slot="${slotId.replaceAll(".", "\\.")}"[^>]*>([\\s\\S]*?)<\\/text>`,
      );
      const match = markup.match(expression);
      assert.ok(match, slotId);
      const line = value.layout.lines[0];
      const span = match[1].match(
        /<tspan[^>]*x="([^"]+)"[^>]*y="([^"]+)"[^>]*font-family="([^"]+)"/,
      );
      assert.ok(span, slotId);
      const offset =
        value.slot.anchor === "middle"
          ? line.run.advance / 2
          : value.slot.anchor === "end"
            ? line.run.advance
            : 0;
      assert.ok(
        Math.abs(Number(span[1]) - (value.slot.x - offset)) < 1e-10,
        slotId,
      );
      assert.equal(Number(span[2]), value.slot.y);
      const presentation = getTextPresentationFromRun({
        style: value.style,
        run: line.run,
      });
      assert.ok(presentation.profile === "generic");
      assert.equal(
        span[3].replaceAll("&#x27;", "'"),
        presentation.spans[0].fontFamily,
      );
    }
  }
});

test("stream footer reserves separate anchored regions for neighboring labels", () => {
  const source = getScopedVideoThemeSource({
    outer: _source(),
    inner: {
      patches: [
        {
          fontSizes: { largeMeta: "3.125rem" },
          other: {
            video: {
              semantic: {
                text: { graphic: { meta: { size: "$fontSizes.largeMeta" } } },
              },
            },
          },
        },
      ],
    },
  });
  const report = _report(
    "packet-stream",
    stockContracts["packet-stream"].defaultInput,
    source,
  );
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "footer.produce" && issue.reason === "word-overflow"
      );
    }),
  );
});

test("merge caption stays between the source and destination panels", () => {
  const source = getScopedVideoThemeSource({
    outer: _source(),
    inner: {
      patches: [
        {
          fontSizes: { largeNote: "6.25rem" },
          other: {
            video: {
              semantic: {
                text: { graphic: { note: { size: "$fontSizes.largeNote" } } },
              },
            },
          },
        },
      ],
    },
  });
  const report = _report(
    "source-merge",
    stockContracts["source-merge"].defaultInput,
    source,
  );
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "displayCopy.merge" && issue.reason === "word-overflow"
      );
    }),
  );
});

test("destination labels respect a wider actual panel outline", () => {
  const base = stockContracts["source-merge"].defaultInput;
  const input = {
    ...base,
    sources: [{ ...base.sources[0], name: "A" }],
    destination: { ...base.destination, label: "WWWWWWW" },
  };
  const source = getScopedVideoThemeSource({
    outer: _source(),
    inner: {
      patches: [
        { components: { Panel: { defaultProps: { strokeWidth: 80 } } } },
      ],
    },
  });
  const report = _report("source-merge", input, source);
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "destination.label" && issue.reason === "word-overflow"
      );
    }),
  );
});

test("source name rejects the neighboring chip's visible outline in preflight", () => {
  const { input, source } = _getSourceNameNeighborFixture(34, 1);
  const report = _report("source-merge", input, source);
  assert.equal(report.ok, false);
  assert.deepEqual(
    report.issues.map((issue) => {
      return issue.slotId;
    }),
    ["sources.0.name"],
  );
  assert.equal(report.issues[0].reason, "word-overflow");
  assert.deepEqual(report.issues[0].fieldPath, ["sources", 0, "name"]);
});

test("source name drawing rejects the neighboring chip outline without parser mediation", () => {
  const fixture = _getSourceNameNeighborFixture(34, 1);
  assert.throws(() => {
    return _renderSourceNameNeighbor(fixture);
  }, /source-merge\/sources\.0\.name: word-overflow/);
});

for (const [description, width, alpha, scale] of [
  ["normal", 1, 1, 1],
  ["hidden thick", 34, 0, 1],
  ["scaled thin", 34, 1, 0.5],
] as const) {
  test(`source name retains its authored baseline with a ${description} chip outline`, () => {
    const fixture = _getSourceNameNeighborFixture(width, alpha, scale);
    const report = _report("source-merge", fixture.input, fixture.source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    const name = report.layouts["sources.0.name"].slot;
    assert.equal(name.x, 143);
    assert.equal(name.y, 197);
    assert.match(
      _renderSourceNameNeighbor(fixture),
      /data-text-slot="sources\.0\.name"/,
    );
  });
}

test("source name clearance uses the effective scaled chip stroke", () => {
  const fixture = _getSourceNameNeighborFixture(17, 1, 2);
  const report = _report("source-merge", fixture.input, fixture.source);
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "sources.0.name" && issue.reason === "word-overflow"
      );
    }),
  );
  assert.throws(() => {
    return _renderSourceNameNeighbor(fixture);
  }, /sources\.0\.name: word-overflow/);
});

function _getSourceNameNeighborFixture(
  chipStrokeWidth: number,
  chipStrokeAlpha: number,
  strokeScale = 1,
  outer = _source(),
) {
  const input = stockContracts["source-merge"].defaultInput;
  return {
    input: {
      ...input,
      sources: [{ ...input.sources[0], kind: "-", name: "W" }],
    },
    source: getScopedVideoThemeSource({
      outer,
      inner: {
        patches: [
          {
            components: {
              SourceMerge: {
                defaultProps: {
                  chipStrokeWidth,
                  chipStrokeAlpha,
                  chipRadius: 0,
                },
              },
            },
            other: { video: { semantic: { stroke: { scale: strokeScale } } } },
          },
        ],
      },
    }),
  };
}

function _renderSourceNameNeighbor({
  input,
  source,
}: ReturnType<typeof _getSourceNameNeighborFixture>) {
  return renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source,
      element: "none",
      children: createElement(SourceRow, {
        source: input.sources[0],
        index: 0,
        frame: 120,
        color: "#123456",
        showPackets: false,
      }),
    }),
  );
}

test("classic source names retain their authored paint despite generic neighbor bounds", () => {
  const outer = VideoThemeSnapshots.toSource({
    snapshot: undefined,
    overrideIds: [],
  });
  const fixture = _getSourceNameNeighborFixture(34, 1, 1, outer);
  const report = _report("source-merge", fixture.input, fixture.source);
  assert.equal(report.ok, true);
  const name = report.layouts["sources.0.name"];
  assert.equal(name.profile, "classic");
  assert.equal(name.slot.x, 143);
  assert.equal(name.slot.y, 197);
  assert.match(
    _renderSourceNameNeighbor(fixture),
    /<text x="143" y="197"[^>]*>W<\/text>/,
  );
});
