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
  const thickFocus = _patchSource(
    { stroke: { default: 12, scale: 3 } },
    "figtreeStudio",
    1.5,
  );
  const report = fixtures.report(preset, columnFocused, thickFocus);
  assert.ok(
    report.issues.some((issue) => {
      return issue.slotId === "caption" && issue.reason === "height-overflow";
    }),
    JSON.stringify(report.issues),
  );
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "options.pocket.label" &&
        issue.reason === "height-overflow"
      );
    }),
    JSON.stringify(report.issues),
  );
  const unfocused = {
    ...columnFocused,
    focus: { kind: "none" as const, id: "" },
  };
  const unfocusedReport = fixtures.report(preset, unfocused, thickFocus);
  assert.equal(
    unfocusedReport.issues.some((issue) => {
      return (
        issue.slotId === "caption" || issue.slotId === "options.pocket.label"
      );
    }),
    false,
    JSON.stringify(unfocusedReport.issues),
  );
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
    return _patchSource(
      {
        corner: { scale: 3 },
        stroke: { default: 1.3, scale },
        text: { graphic: { data: { stroke: 0.1 } } },
      },
      "figtreeStudio",
      1.5,
    );
  };
  const boundaryReport = fixtures.report(preset, input, source(2.05));
  assert.equal(boundaryReport.ok, false);
  assert.deepEqual(
    boundaryReport.issues.map((issue) => {
      return [issue.slotId, issue.reason];
    }),
    [["options.pocket.label", "word-overflow"]],
  );
  const thinnerReport = fixtures.report(preset, input, source(2.0));
  assert.equal(thinnerReport.ok, false);
  assert.deepEqual(
    thinnerReport.issues.map((issue) => {
      return [issue.slotId, issue.reason];
    }),
    [["options.pocket.label", "word-overflow"]],
  );
});

test("capability matrix row focus reserves stroke for focused row, adjacent rows, and column headers", () => {
  const base = stockContracts[preset].defaultInput;
  const firstRowFocused = {
    ...base,
    focus: { kind: "row" as const, id: "pencil" },
    capabilities: base.capabilities.map((row, index) => {
      return index === 0
        ? {
            ...row,
            label: "WWWWWWWWWWWWWWWWWWWWWW",
            cells: row.cells.map((cell) => {
              return { ...cell, note: "WWWWWWWWWWWWWWWWWW" };
            }),
          }
        : row;
    }),
  };
  const thickFocus = _patchSource({ stroke: { default: 12, scale: 3 } });
  const report = fixtures.report(preset, firstRowFocused, thickFocus);
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "capabilities.pencil.label" &&
        issue.reason === "height-overflow"
      );
    }),
    JSON.stringify(report.issues),
  );
  const noFocus = {
    ...firstRowFocused,
    focus: { kind: "none" as const, id: "" },
  };
  const noFocusReport = fixtures.report(preset, noFocus, thickFocus);
  assert.equal(
    noFocusReport.issues.some((issue) => {
      return issue.slotId === "capabilities.pencil.label";
    }),
    false,
    JSON.stringify(noFocusReport.issues),
  );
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
    cornerReport.issues.some((issue) => {
      return (
        issue.slotId === "capabilities.ruler.label" &&
        issue.reason === "word-overflow"
      );
    }),
    JSON.stringify(cornerReport.issues),
  );
  assert.equal(
    cornerReport.issues.some((issue) => {
      return issue.slotId === "capabilities.pencil.label";
    }),
    false,
    JSON.stringify(cornerReport.issues),
  );
  const roughBox = _patchSource({
    sketch: { box: { roughness: 2, bowing: 2, seed: 1, randomness: 1 } },
  });
  const roughReport = fixtures.report(preset, base, roughBox);
  ["capabilities.pencil.label", "cells.refill.pocket"].forEach((slotId) => {
    assert.ok(
      roughReport.issues.some((issue) => {
        return (
          issue.slotId === slotId &&
          issue.reason === "unsupported-geometry" &&
          issue.field === "sketch.box"
        );
      }),
      `${slotId}:${JSON.stringify(roughReport.issues)}`,
    );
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
  const slots = fixtures.slots(preset, input, perStateThreshold);
  const slotById = new Map(
    slots.map((slot) => {
      return [slot.slotId, slot];
    }),
  );
  // Half-stroke = 10.5: each state stops before the next glyph's left stroke.
  assert.equal(
    slotById.get("stateLabels.included")!.availableBounds!.x +
      slotById.get("stateLabels.included")!.availableBounds!.width,
    294 - 7 - 10.5,
  );
  assert.equal(
    slotById.get("stateLabels.absent")!.availableBounds!.x +
      slotById.get("stateLabels.absent")!.availableBounds!.width,
    512 - 8 - 10.5,
  );
  assert.equal(
    slotById.get("stateLabels.conditional")!.availableBounds!.x +
      slotById.get("stateLabels.conditional")!.availableBounds!.width,
    730 - 6 - 10.5,
  );
  assert.equal(
    slotById.get("stateLabels.unknown")!.availableBounds!.x +
      slotById.get("stateLabels.unknown")!.availableBounds!.width,
    960,
  );
  // At half-stroke 10.5: included (right=8) and conditional (right=8) hit
  // their own glyph, while absent (right=7, edge=311.5) and unknown
  // (right=7.0625, edge=747.5625) remain clear.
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
  const conditionalRowSlots = fixtures.slots(
    preset,
    { ...base, focus: { kind: "none" as const, id: "" } },
    maxStroke,
  );
  const refillLabel = conditionalRowSlots.find((slot) => {
    return slot.slotId === "capabilities.refill.label";
  })!;
  assert.equal(
    refillLabel.availableBounds!.x + refillLabel.availableBounds!.width,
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
