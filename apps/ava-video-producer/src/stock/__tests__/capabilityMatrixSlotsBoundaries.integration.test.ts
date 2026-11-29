/** Geometry, focus, corner, and face regressions for Capability Matrix. */
import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { CapabilityMatrix } from "../presets/CapabilityMatrix/CapabilityMatrix";
import { invalidInputs } from "../presets/CapabilityMatrix/CapabilityMatrix.fixtures";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { GeneralCaptionFixtures as fixtures } from "./GeneralCaptionFixtures";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "capability-matrix";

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
  reason?: string,
  field?: string,
): boolean {
  return report.issues.some((issue) => {
    return (
      issue.slotId === slotId &&
      (reason === undefined || issue.reason === reason) &&
      (field === undefined || issue.field === field)
    );
  });
}

test("capability matrix rejects missing glyphs in preflight and drawing while ignoring disabled notes", () => {
  const base = stockContracts[preset].defaultInput;
  const hiddenNoteInput = {
    ...base,
    showNotes: false,
    capabilities: base.capabilities.map((row, index) => {
      return index === 0
        ? {
            ...row,
            cells: row.cells.map((cell, cellIndex) => {
              return cellIndex === 0 ? { ...cell, note: "界" } : cell;
            }),
          }
        : row;
    }),
  };
  assert.equal(fixtures.report(preset, hiddenNoteInput).ok, true);
  const badCaption = { ...base, caption: "界" };
  assert.deepEqual(
    fixtures.report(preset, badCaption).issues.map((issue) => {
      return [issue.slotId, issue.reason];
    }),
    [["caption", "unsupported-sequence"]],
  );
  assert.throws(() => {
    return fixtures.render(preset, badCaption);
  }, /caption/);
  invalidInputs.forEach((invalid) => {
    assert.throws(() => {
      return fixtures.slots(preset, invalid);
    });
  });
});

test("capability matrix same-input face boundary passes Figtree while rejecting Inter and Mono on focused column", () => {
  const changed = stockContracts[preset].fixtures.find((fixture) => {
    return fixture.id === "changed";
  })!.input;
  assert.equal(
    fixtures.report(preset, changed, getChartSource("figtreeStudio")).ok,
    true,
  );
  ["inter", "jetbrainsMono"].forEach((font) => {
    const report = fixtures.report(preset, changed, getChartSource(font));
    assert.deepEqual(
      report.issues.map((issue) => {
        return [issue.slotId, issue.reason];
      }),
      [["options.local.label", "height-overflow"]],
    );
    assert.throws(() => {
      return renderToStaticMarkup(
        createElement(VideoThemeProvider, {
          source: getChartSource(font),
          element: "none",
          children: createElement(CapabilityMatrix, {
            id: `matrix-face-boundary-${font}`,
            input: changed,
            frame: 150,
            accent: "#aabbcc",
          }),
        }),
      );
    }, /options\.local\.label/);
  });
});

test("capability matrix column focus reserves top stroke for caption, focused header, and rough box", () => {
  const base = stockContracts[preset].defaultInput;
  const columnFocused = {
    ...base,
    caption: "WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW",
    focus: { kind: "column" as const, id: "pocket" },
  };
  const unfocused = {
    ...columnFocused,
    focus: { kind: "none" as const, id: "" },
  };
  const thickFocus = _patchSource({ stroke: { default: 12, scale: 3 } });
  const report = fixtures.report(preset, columnFocused, thickFocus);
  assert.ok(_hasIssue(report, "caption", "height-overflow"));
  assert.ok(_hasIssue(report, "options.pocket.label", "height-overflow"));
  const unfocusedReport = fixtures.report(preset, unfocused, thickFocus);
  assert.equal(_hasIssue(unfocusedReport, "caption"), false);
  assert.equal(_hasIssue(unfocusedReport, "options.pocket.label"), false);
  const roughBox = _patchSource({
    sketch: { box: { roughness: 2, bowing: 2, seed: 1, randomness: 1 } },
  });
  const roughColumnReport = fixtures.report(preset, columnFocused, roughBox);
  ["caption", "options.pocket.label", "cells.refill.pocket"].forEach((id) => {
    assert.ok(
      _hasIssue(roughColumnReport, id, "unsupported-geometry", "sketch.box"),
      `${id}:${JSON.stringify(roughColumnReport.issues)}`,
    );
  });
  const roughUnfocused = fixtures.report(preset, unfocused, roughBox);
  assert.equal(_hasIssue(roughUnfocused, "caption"), false);
});

test("capability matrix focused column corner retains full inset at vertical stroke rounding boundary", () => {
  const base = stockContracts[preset].defaultInput;
  const input = {
    ...base,
    focus: { kind: "column" as const, id: "pocket" },
    options: [
      { id: "pocket", label: "WWWWWWWWWWWWWWWW" },
      { id: "desk", label: "Desk" },
    ],
  };
  const source = (scale: number) => {
    return _patchSource({
      corner: { scale: 3 },
      stroke: { default: 1.3, scale },
      text: { graphic: { data: { stroke: 0.1 } } },
    });
  };
  [2.05, 2.0].forEach((scale) => {
    const report = fixtures.report(preset, input, source(scale));
    assert.equal(report.ok, false);
    assert.deepEqual(
      report.issues.map((issue) => {
        return [issue.slotId, issue.reason];
      }),
      [["options.pocket.label", "word-overflow"]],
    );
  });
});

test("capability matrix row focus reserves stroke for focused row, adjacent rows, and column headers", () => {
  const base = stockContracts[preset].defaultInput;
  const firstRowFocused = {
    ...base,
    focus: { kind: "row" as const, id: "pencil" },
    options: [
      { id: "pocket", label: "WWWWWWWWWWWWWWWWWW" },
      { id: "desk", label: "Desk kit" },
      { id: "studio", label: "Studio" },
    ],
    capabilities: base.capabilities.map((row, index) => {
      const cells = [
        ...row.cells.map((cell) => {
          return index === 0 ? { ...cell, note: "WWWWWWWW" } : cell;
        }),
        { optionId: "studio", state: "unknown" as const, note: "" },
      ];
      return index === 0
        ? { ...row, label: "WWWWWWWWWWWW", cells }
        : { ...row, cells };
    }),
  };
  const thickFocus = _patchSource({
    stroke: { default: 12, scale: 3 },
    text: { graphic: { data: { letterSpacing: 0.4 } } },
  });
  const report = fixtures.report(preset, firstRowFocused, thickFocus);
  const noFocusReport = fixtures.report(
    preset,
    { ...firstRowFocused, focus: { kind: "none" as const, id: "" } },
    thickFocus,
  );
  [
    "capabilities.pencil.label",
    "capabilities.ruler.label",
    "options.pocket.label",
  ].forEach((id) => {
    assert.ok(_hasIssue(report, id, "height-overflow"), id);
    assert.equal(_hasIssue(noFocusReport, id), false, id);
  });
});

test("capability matrix panel StockRect reserves rounded corners and rough-box geometry", () => {
  const base = stockContracts[preset].defaultInput;
  const twoRow = {
    ...base,
    focus: { kind: "none" as const, id: "" },
    capabilities: [
      { ...base.capabilities[0], label: "A" },
      { ...base.capabilities[1], label: "WWWWWW WWWWWW WWWWW gg" },
    ],
  };
  const maxPanelCorner = _patchSource(
    {
      corner: { scale: 3 },
      text: { graphic: { data: { letterSpacing: 0.4 } } },
    },
    "figtreeStudio",
    1.45,
  );
  const cornerReport = fixtures.report(preset, twoRow, maxPanelCorner);
  assert.ok(
    _hasIssue(cornerReport, "capabilities.ruler.label", "word-overflow"),
  );
  assert.equal(_hasIssue(cornerReport, "capabilities.pencil.label"), false);
  const roughBox = _patchSource({
    sketch: { box: { roughness: 2, bowing: 2, seed: 1, randomness: 1 } },
  });
  const roughReport = fixtures.report(preset, base, roughBox);
  ["capabilities.pencil.label", "cells.refill.pocket"].forEach((id) => {
    assert.ok(_hasIssue(roughReport, id, "unsupported-geometry", "sketch.box"));
  });
});

test("capability matrix legend and cell right limits clear adjacent glyph strokes", () => {
  const base = stockContracts[preset].defaultInput;
  const input = {
    ...base,
    focus: { kind: "none" as const, id: "" },
    showNotes: false,
    stateLabels: {
      included: "A",
      absent: "A",
      conditional: "A",
      unknown: "A",
    },
  };
  const perStateThreshold = _patchSource({
    stroke: { default: 10.5, scale: 2 },
  });
  const slotById = new Map(
    fixtures.slots(preset, input, perStateThreshold).map((slot) => {
      return [slot.slotId, slot];
    }),
  );
  // Half-stroke = 10.5: each state stops before the next glyph's left stroke.
  const stateExpectations: ReadonlyArray<readonly [string, number]> = [
    ["stateLabels.included", 294 - 7 - 10.5],
    ["stateLabels.absent", 512 - 8 - 10.5],
    ["stateLabels.conditional", 730 - 6 - 10.5],
    ["stateLabels.unknown", 960],
  ];
  stateExpectations.forEach(([id, expectedRight]) => {
    const bounds = slotById.get(id)?.availableBounds;
    assert.ok(bounds, id);
    assert.equal(bounds.x + bounds.width, expectedRight, id);
  });
  // At half-stroke 10.5: included (right=8) and conditional (right=8) hit
  // their own glyph, while absent (right=7) and unknown (right=7.0625) clear.
  const report = fixtures.report(preset, input, perStateThreshold);
  assert.deepEqual(
    report.issues.map((issue) => {
      return [issue.slotId, issue.reason];
    }),
    [
      ["stateLabels.included", "word-overflow"],
      ["stateLabels.conditional", "word-overflow"],
    ],
  );
  // At max valid half-stroke 18, a conditional glyph at colX+24 protrudes 2px
  // left of the divider (colX + 24 - 8 - 18 = colX - 2).
  const maxStroke = _patchSource({ stroke: { default: 12, scale: 3 } });
  const refillLabel = fixtures
    .slots(
      preset,
      { ...base, focus: { kind: "none" as const, id: "" } },
      maxStroke,
    )
    .find((slot) => {
      return slot.slotId === "capabilities.refill.label";
    });
  assert.ok(refillLabel?.availableBounds);
  assert.equal(
    refillLabel.availableBounds.x + refillLabel.availableBounds.width,
    302 + 24 - 8 - 18,
  );
});

test("capability matrix preserves Classic admission with rough geometry and thick strokes", () => {
  const input = stockContracts[preset].defaultInput;
  const classicRough = _patchSource(
    {
      sketch: {
        box: { roughness: 2, bowing: 2, seed: 1, randomness: 1 },
        shape: { roughness: 2, bowing: 2, seed: 1, randomness: 1 },
      },
      stroke: { default: 12, scale: 3 },
    },
    "arial",
  );
  assert.equal(fixtures.report(preset, input, classicRough).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicRough, 150);
  });
});
