import assert from "node:assert/strict";
import test from "node:test";
import { getTextPresentationFromRun } from "../../textMetrics/theme/getTextPresentationFromRun";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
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
      if (value.profile !== "generic") continue;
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
