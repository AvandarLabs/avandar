import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import {
  dotMatrixInputSchema,
  dotMatrixStructuralInputSchema,
} from "../presets/DotMatrix/DotMatrix.schema";
import { stockContracts } from "../registry/stockContracts";
import {
  getInterfaceReport,
  getInterfaceSource,
  renderInterface,
} from "./interfaceSlots.fixtures";

function _createCaptionSize26Source(font: string) {
  return getScopedVideoThemeSource({
    outer: getInterfaceSource(font),
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: { text: { graphic: { caption: { size: "26" } } } },
            },
          },
        },
      ],
    },
  });
}

function _createMixedClassicCaptionSource() {
  return getScopedVideoThemeSource({
    outer: getInterfaceSource(),
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: { text: { graphic: { caption: { family: "arial" } } } },
            },
          },
        },
      ],
    },
  });
}

function _createDividerSketchSource(font: string, color: string) {
  return getScopedVideoThemeSource({
    outer: getInterfaceSource(font),
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: {
                color: { line: color },
                sketch: {
                  shape: { roughness: 2, bowing: 2, seed: 1, randomness: 1 },
                },
              },
            },
          },
        },
      ],
    },
  });
}

function _assertDisabledLegendLabel(label: string): void {
  const input = {
    ...stockContracts["dot-matrix"].defaultInput,
    showLegend: false,
    groups: [{ label, value: 25, selected: true }],
  };
  assert.equal(dotMatrixInputSchema.safeParse(input).success, false);
  assert.equal(dotMatrixStructuralInputSchema.safeParse(input).success, true);
  const classic = getInterfaceReport(
    "dot-matrix",
    input,
    getInterfaceSource("arial"),
  );
  assert.equal(classic.ok, false);
  assert.ok(
    classic.issues.some((issue) => {
      return issue.slotId === "groups.0.label";
    }),
  );
  const generic = getInterfaceReport("dot-matrix", input);
  assert.equal(generic.ok, true, JSON.stringify(generic.issues));
  assert.ok(
    !Object.keys(generic.layouts).some((id) => {
      return id.startsWith("groups.");
    }),
  );
  assert.doesNotMatch(
    renderInterface("dot-matrix", input),
    /data-text-slot="groups\./,
  );
}

function _assertWideCohortLegendOverflow(input: unknown): void {
  const wide = getInterfaceReport(
    "dot-matrix",
    input,
    _createCaptionSize26Source("inter"),
  );
  assert.equal(wide.ok, false);
  assert.ok(
    wide.issues.some((issue) => {
      return issue.slotId === "groups.0.legend" && issue.requiredWidth! > 173;
    }),
  );
  assert.doesNotThrow(() => {
    return renderInterface(
      "dot-matrix",
      input,
      _createCaptionSize26Source("jetbrainsMono"),
    );
  });
}

function _assertCohortLegendForLength(length: number): void {
  const input = {
    ...stockContracts["dot-matrix"].defaultInput,
    groups: [{ label: "W".repeat(length), value: 25, selected: true }],
  };
  assert.equal(dotMatrixInputSchema.safeParse(input).success, length === 7);
  const classic = getInterfaceReport(
    "dot-matrix",
    input,
    getInterfaceSource("arial"),
  );
  assert.equal(classic.ok, length === 7);
  if (!classic.ok) {
    assert.ok(
      classic.issues.some((issue) => {
        return (
          issue.slotId === "groups.0.legend" &&
          issue.availableWidth === 124 &&
          issue.requiredWidth === 136
        );
      }),
    );
  }
  const narrow = getInterfaceReport(
    "dot-matrix",
    input,
    _createCaptionSize26Source("jetbrainsMono"),
  );
  assert.equal(narrow.ok, true, JSON.stringify(narrow.issues));
  const legend = narrow.layouts["groups.0.legend"];
  assert.equal(legend.slot.text, `25 ${"W".repeat(length)}`);
  assert.equal(legend.slot.width, 173);
  if (length === 8) {
    _assertWideCohortLegendOverflow(input);
  }
}

test("disabled legends preserve classic admission and omit unused generic copy", () => {
  for (const label of ["WWWWWWWW", "漢漢漢漢漢漢漢漢"]) {
    _assertDisabledLegendLabel(label);
  }
  const valid = {
    ...stockContracts["dot-matrix"].defaultInput,
    showLegend: false,
  };
  const classic = getInterfaceReport(
    "dot-matrix",
    valid,
    getInterfaceSource("arial"),
  );
  assert.equal(
    classic.layouts["groups.0.label"].slot.purpose,
    "classic-validation",
  );
  assert.equal(
    getInterfaceReport("dot-matrix", valid, _createMixedClassicCaptionSource())
      .layouts["groups.0.label"].slot.purpose,
    "classic-validation",
  );
});

test("joined cohort legend measures actual font while preserving label-only classic boundaries", () => {
  for (const length of [7, 8]) {
    _assertCohortLegendForLength(length);
  }
});

test("repeated cohort legends stop before the next painted circle", () => {
  const source = _createCaptionSize26Source("jetbrainsMono");
  const group = { label: "WWWWWWWW", value: 25, selected: true };
  const single = {
    ...stockContracts["dot-matrix"].defaultInput,
    groups: [group],
  };
  assert.equal(getInterfaceReport("dot-matrix", single, source).ok, true);
  const repeated = {
    ...single,
    groups: [group, { label: "b", value: 1, selected: false }],
  };
  const report = getInterfaceReport("dot-matrix", repeated, source);
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "groups.0.legend" &&
        issue.field === "availableBounds" &&
        issue.requiredBounds!.xMax > 262
      );
    }),
  );
  const slots = stockContracts["dot-matrix"].textLayout!.getSlots({
    input: repeated,
    theme: makeResolvedVideoThemeFromSource(source),
    canvas: { width: 960, height: 600 },
  });
  const first = slots.find((slot) => {
    return slot.slotId === "groups.0.legend";
  });
  const last = slots.find((slot) => {
    return slot.slotId === "groups.1.legend";
  });
  assert.ok(first?.policy === "single-line" && last?.policy === "single-line");
  assert.deepEqual(
    [
      first.width,
      first.availableBounds!.width,
      last.width,
      last.availableBounds!.width,
    ],
    [173, 168, 173, 173],
  );
});

test("cohort count clearance begins beyond the actual divider outline", () => {
  for (const scale of [1, 2]) {
    const source = getScopedVideoThemeSource({
      outer: getInterfaceSource(),
      inner: {
        patches: [{ other: { video: { semantic: { stroke: { scale } } } } }],
      },
    });
    const input = stockContracts["dot-matrix"].defaultInput;
    const markup = renderInterface("dot-matrix", input, source);
    const divider = markup.match(/<path\b[^>]*d="M705 181 V450"[^>]*>/)?.[0];
    assert.ok(divider);
    const strokeWidth = Number(divider.match(/stroke-width="([^"]+)"/)?.[1]);
    assert.ok(strokeWidth > 0);
    const slots = stockContracts["dot-matrix"].textLayout!.getSlots({
      input,
      theme: makeResolvedVideoThemeFromSource(source),
      canvas: { width: 960, height: 600 },
    });
    const slot = slots.find((candidate) => {
      return candidate.slotId === "selectedCount";
    });
    assert.ok(slot?.policy === "single-line");
    assert.equal(slot.availableBounds!.x, 705 + strokeWidth / 2);
  }
});

for (const { font, color, fits } of [
  { font: "figtreeStudio", color: "#000000ff", fits: false },
  { font: "figtreeStudio", color: "#00000001", fits: false },
  { font: "figtreeStudio", color: "#00000000", fits: true },
  { font: "arial", color: "#000000ff", fits: true },
]) {
  test(`divider roughness and visible alpha preserve ${font}/${color} policy`, () => {
    const source = _createDividerSketchSource(font, color);
    const input = stockContracts["dot-matrix"].defaultInput;
    const report = getInterfaceReport("dot-matrix", input, source);
    assert.equal(report.ok, fits, JSON.stringify(report.issues));
    if (!fits) {
      assert.ok(
        report.issues.some((issue) => {
          return (
            issue.slotId === "selectedCount" &&
            issue.reason === "unsupported-geometry" &&
            issue.field === "sketch.shape"
          );
        }),
      );
    }
    const slots = stockContracts["dot-matrix"].textLayout!.getSlots({
      input,
      theme: makeResolvedVideoThemeFromSource(source),
      canvas: { width: 960, height: 600 },
    });
    const slot = slots.find((candidate) => {
      return candidate.slotId === "selectedCount";
    });
    assert.ok(slot?.policy === "single-line");
    if (color === "#00000000") {
      assert.equal(slot.availableBounds!.x, 705);
    }
  });
}
