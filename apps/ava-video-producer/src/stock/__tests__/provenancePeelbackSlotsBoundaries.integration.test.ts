/** Geometry, face-boundary, and underline tests for Provenance Peelback. */
import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { ProvenancePeelback } from "../presets/ProvenancePeelback/ProvenancePeelback";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { GeneralPdfProvenanceFixtures as fixtures } from "./GeneralPdfProvenanceFixtures";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "provenance-peelback";
const roughProfile = { roughness: 2, bowing: 2, seed: 1, randomness: 1 };

function _patchSource(
  semantic: Record<string, unknown>,
  font = "figtreeStudio",
  lineHeight = 1.5,
) {
  return getScopedVideoThemeSource({
    outer: getChartSource(font, lineHeight),
    inner: { patches: [{ other: { video: { semantic } } }] },
  });
}

function _hasIssue(
  report: TextFitReport,
  slotId: string,
  reason: string,
  field?: string,
): boolean {
  return report.issues.some((issue) => {
    return (
      issue.slotId === slotId &&
      issue.reason === reason &&
      (field === undefined || issue.field === field)
    );
  });
}

test("provenance peelback rejects missing glyphs in preflight and checked drawing while ignoring disabled locators", () => {
  const base = stockContracts[preset].defaultInput;
  const hiddenLocator = {
    ...base,
    showLocators: false,
    sources: [{ ...base.sources[0], locator: "界" }, base.sources[1]],
  };
  assert.equal(fixtures.report(preset, hiddenLocator).ok, true);

  const badInput = {
    ...base,
    sources: [{ ...base.sources[0], excerpt: "界" }, base.sources[1]],
  };
  const report = fixtures.report(preset, badInput);
  assert.deepEqual(
    report.issues.map((issue) => {
      return [issue.slotId, issue.reason];
    }),
    [["sources.0.excerpt", "unsupported-sequence"]],
  );
  assert.throws(() => {
    return fixtures.render(preset, badInput);
  }, /sources\.0\.excerpt/);

  [
    {},
    { ...base, extra: true },
    { ...base, selectedSourceId: "missing" },
    { ...base, sources: [base.sources[0], base.sources[0]] },
  ].forEach((invalid) => {
    assert.throws(() => {
      return fixtures.slots(preset, invalid);
    });
  });
});

test("provenance peelback same-input face boundary passes Mono and rejects Figtree in preflight and checked drawing", () => {
  const base = stockContracts[preset].defaultInput;
  const input = {
    ...base,
    citationLabel: "W".repeat(24),
  };
  const source = (font: string) => {
    return _patchSource(
      { text: { graphic: { data: { weight: "700", letterSpacing: 0.4 } } } },
      font,
      1.5,
    );
  };
  assert.equal(
    fixtures.report(preset, input, source("jetbrainsMono")).ok,
    true,
  );
  const figtreeReport = fixtures.report(preset, input, source("figtreeStudio"));
  assert.deepEqual(
    figtreeReport.issues.map((issue) => {
      return [issue.slotId, issue.reason];
    }),
    [["citationLabel", "line-overflow"]],
  );
  assert.throws(() => {
    return renderToStaticMarkup(
      createElement(VideoThemeProvider, {
        source: source("figtreeStudio"),
        element: "none",
        children: createElement(ProvenancePeelback, {
          id: "prov-face-boundary",
          input,
          frame: 150,
          accent: "#72d5bd",
        }),
      }),
    );
  }, /citationLabel/);
});

test("provenance peelback enforces underline stroke collision against selected excerpt lines and focal link intrusion", () => {
  const base = stockContracts[preset].defaultInput;
  const twoLineSelected = {
    ...base,
    sources: [
      {
        ...base.sources[0],
        excerpt: `${"W".repeat(30)} ${"W".repeat(20)}`,
      },
      base.sources[1],
    ],
  };
  const safeStroke = fixtures.report(
    preset,
    twoLineSelected,
    _patchSource({ stroke: { hairline: 1, scale: 1 } }, "figtreeStudio", 1.5),
  );
  assert.equal(safeStroke.ok, true, JSON.stringify(safeStroke.issues));

  const collidingStroke = fixtures.report(
    preset,
    twoLineSelected,
    _patchSource({ stroke: { hairline: 8, scale: 2 } }, "figtreeStudio", 1.5),
  );
  assert.ok(
    _hasIssue(collidingStroke, "sources.0.excerpt", "height-overflow"),
    JSON.stringify(collidingStroke.issues),
  );

  const thickFocalLinkSlots = fixtures.slots(
    preset,
    base,
    _patchSource({ stroke: { hairline: 12, scale: 3 } }, "figtreeStudio", 1.5),
  );
  const selectedTitleBounds = thickFocalLinkSlots.find((candidate) => {
    return candidate.slotId === "sources.0.title";
  })!.availableBounds!;
  assert.equal(selectedTitleBounds.x, 2);
  const thickFocalLink = fixtures.report(
    preset,
    base,
    _patchSource({ stroke: { hairline: 12, scale: 3 } }, "figtreeStudio", 1.5),
  );
  assert.ok(
    _hasIssue(thickFocalLink, "sources.0.excerpt", "height-overflow"),
    JSON.stringify(thickFocalLink.issues),
  );
});

test("provenance peelback enforces fan rotation interior, summary tab separation, and rounded corners", () => {
  const base = stockContracts[preset].defaultInput;
  const tallUnselected = {
    ...base,
    sourceArrangement: "fan" as const,
    sources: [
      base.sources[0],
      {
        ...base.sources[1],
        excerpt: Array(7).fill("WWWWWWWWWW").join(" ").slice(0, 78),
      },
    ],
  };
  const fanSource = _patchSource(
    { text: { graphic: { data: { letterSpacing: 0.3 } } } },
    "figtreeStudio",
    1.5,
  );
  const fanSlot = fixtures
    .slots(preset, tallUnselected, fanSource)
    .find((candidate) => {
      return candidate.slotId === "sources.1.excerpt";
    })!;
  const parallelSlot = fixtures
    .slots(
      preset,
      { ...tallUnselected, sourceArrangement: "parallel-sheets" as const },
      fanSource,
    )
    .find((candidate) => {
      return candidate.slotId === "sources.1.excerpt";
    })!;
  assert.ok(
    fanSlot.availableBounds!.height < parallelSlot.availableBounds!.height,
  );

  const summaryOverflow = fixtures.report(
    preset,
    {
      ...base,
      summary: {
        label: "W".repeat(32),
        text: "W".repeat(82),
      },
    },
    _patchSource(
      { text: { graphic: { data: { letterSpacing: 0.35 } } } },
      "figtreeStudio",
      2.2,
    ),
  );
  assert.ok(_hasIssue(summaryOverflow, "summary.text", "height-overflow"));

  const getTabWidth = (scale: number) => {
    return fixtures
      .slots(preset, base, _patchSource({ corner: { scale } }))
      .find((candidate) => {
        return candidate.slotId === "citationLabel";
      })!.availableBounds!.width;
  };
  assert.ok(getTabWidth(3) < getTabWidth(0));
});

test("provenance peelback attributes rough box and rough shape geometry to exact affected slots", () => {
  const base = stockContracts[preset].defaultInput;
  const roughBox = fixtures.report(
    preset,
    base,
    _patchSource({ sketch: { box: roughProfile } }),
  );
  [
    "summary.label",
    "summary.text",
    "citationLabel",
    "sources.0.title",
    "sources.0.excerpt",
    "sources.1.excerpt",
  ].forEach((slotId) => {
    assert.ok(
      _hasIssue(roughBox, slotId, "unsupported-geometry", "sketch.box"),
    );
  });

  const roughShape = fixtures.report(
    preset,
    base,
    _patchSource({ sketch: { shape: roughProfile } }),
  );
  assert.ok(
    _hasIssue(
      roughShape,
      "citationLabel",
      "unsupported-geometry",
      "sketch.shape",
    ),
  );
  assert.ok(
    _hasIssue(
      roughShape,
      "sources.0.excerpt",
      "unsupported-geometry",
      "sketch.shape",
    ),
  );
  assert.equal(
    roughShape.issues.some((issue) => {
      return issue.slotId === "sources.1.excerpt";
    }),
    false,
  );
});
