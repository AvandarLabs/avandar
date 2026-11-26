/** Charge Reference Alignment face, clearance, corner, and sketch bounds. */

import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import {
  CHANGED_INPUT,
  DEFAULT_INPUT,
  DENSE_INPUT,
} from "../presets/ChargeReferenceAlignment/ChargeReferenceAlignment.fixtures";
import { SupportAllocationAlignmentGisFixtures as fixtures } from "./SupportAllocationAlignmentGisFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";

const PRESET = "charge-reference-alignment" as const;

function _patchCornerScale(scale: number): VideoThemeSource {
  return fixtures.patchTheme({
    font: "inter",
    patch: {
      other: {
        video: {
          atomic: { multiplier: { selected: scale } },
          semantic: { corner: { scale: "$atomic.multiplier.selected" } },
        },
      },
    },
  });
}

function _patchRoughSketch(kind: "box" | "shape"): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: {
          semantic: { sketch: { [kind]: "$sketch.profile.rough" } },
        },
      },
    },
  });
}

test("charge-reference-alignment face boundary passes under JetBrains Mono and rejects wider faces", () => {
  const boundaryInput = {
    ...DEFAULT_INPUT,
    copy: {
      ...DEFAULT_INPUT.copy,
      invoice: "WWWWWWWWWWW WWWWWWWWWWW WWWWWWWW",
    },
  };
  const monoReport = fixtures.report(
    PRESET,
    boundaryInput,
    fixtures.theme("jetbrainsMono", 3.8),
  );
  assert.equal(monoReport.ok, true, JSON.stringify(monoReport.issues));
  const figtreeReport = fixtures.report(
    PRESET,
    boundaryInput,
    fixtures.theme("figtreeStudio", 3.8),
  );
  assert.equal(figtreeReport.ok, false);
  assert.ok(
    figtreeReport.issues.some((issue) => {
      return (
        issue.slotId === "copy.invoice" && issue.reason === "height-overflow"
      );
    }),
    JSON.stringify(figtreeReport.issues),
  );
  const interReport = fixtures.report(
    PRESET,
    boundaryInput,
    fixtures.theme("inter", 3.8),
  );
  assert.equal(interReport.ok, false);
  assert.ok(
    interReport.issues.some(propEq("slotId", "copy.invoice")),
    JSON.stringify(interReport.issues),
  );
});

test("obstacle-free text-to-text clearance rejects wrapped copy.procedure overlapping copy.provider", () => {
  const spacedTheme = fixtures.patchDataText({
    font: "figtreeStudio",
    lineHeight: 3.2,
    letterSpacing: 0.25,
  });
  const procedure = "WWWWWWWW WWWWWWW";
  const control = {
    ...DEFAULT_INPUT,
    copy: { ...DEFAULT_INPUT.copy, procedure, provider: " " },
  };
  const colliding = {
    ...DEFAULT_INPUT,
    copy: { ...DEFAULT_INPUT.copy, procedure, provider: "Provider" },
  };
  const passReport = fixtures.report(PRESET, control, spacedTheme);
  assert.equal(passReport.ok, true, JSON.stringify(passReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(PRESET, control, spacedTheme, 150);
  });
  const failReport = fixtures.report(PRESET, colliding, spacedTheme);
  assert.equal(failReport.ok, false);
  ["copy.procedure", "copy.provider"].forEach((slotId) => {
    assert.ok(
      failReport.issues.some((issue) => {
        return issue.slotId === slotId && issue.reason === "height-overflow";
      }),
      JSON.stringify(failReport.issues),
    );
  });
  assert.throws(() => {
    return fixtures.render(PRESET, colliding, spacedTheme, 150);
  }, /copy\.(procedure|provider)/);
});

test("rounded chip corners additively inset literal-data window bounds", () => {
  const sharpSlots = fixtures.slots(PRESET, DENSE_INPUT, _patchCornerScale(0));
  const pillSlots = fixtures.slots(PRESET, DENSE_INPUT, _patchCornerScale(3));
  const sharpSlot = sharpSlots.find(propEq("slotId", "invoice.providerKey"));
  const pillSlot = pillSlots.find(propEq("slotId", "invoice.providerKey"));
  assert.ok(sharpSlot?.availableBounds && pillSlot?.availableBounds);
  assert.ok(pillSlot.availableBounds.x > sharpSlot.availableBounds.x);
  assert.ok(
    pillSlot.availableBounds.x + pillSlot.availableBounds.width <
      sharpSlot.availableBounds.x + sharpSlot.availableBounds.width,
  );
});

test("rough box sketch profiles attribute sketch.box to window-bounded slots", () => {
  const boxReport = fixtures.report(
    PRESET,
    DEFAULT_INPUT,
    _patchRoughSketch("box"),
  );
  assert.equal(boxReport.ok, false);
  ["invoice.procedureCode", "reference.sourceLabel"].forEach((slotId) => {
    assert.ok(
      boxReport.issues.some((issue) => {
        return (
          issue.slotId === slotId &&
          issue.reason === "unsupported-geometry" &&
          issue.field === "sketch.box"
        );
      }),
      JSON.stringify(boxReport.issues),
    );
  });
});

test("rough shape sketch profiles attribute sketch.shape to ruler, bracket, footer, and mismatch slots", () => {
  const shapeTheme = _patchRoughSketch("shape");
  const shapeReport = fixtures.report(PRESET, DEFAULT_INPUT, shapeTheme);
  assert.equal(shapeReport.ok, false);
  [
    "rulers.0.amount",
    "comparison.difference",
    "copy.matched",
    "copy.review",
    "copy.example",
  ].forEach((slotId) => {
    assert.ok(
      shapeReport.issues.some((issue) => {
        return (
          issue.slotId === slotId &&
          issue.reason === "unsupported-geometry" &&
          issue.field === "sketch.shape"
        );
      }),
      JSON.stringify(shapeReport.issues),
    );
  });
  const mismatchReport = fixtures.report(PRESET, CHANGED_INPUT, shapeTheme);
  ["invoice.payerKey", "reference.payerKey"].forEach((slotId) => {
    assert.ok(
      mismatchReport.issues.some((issue) => {
        return (
          issue.slotId === slotId &&
          issue.reason === "unsupported-geometry" &&
          issue.field === "sketch.shape"
        );
      }),
      JSON.stringify(mismatchReport.issues),
    );
  });
});

test("charge-reference-alignment clamps collapsed post-clearance bounds without invalid-input issues", () => {
  const report = fixtures.report(PRESET, DENSE_INPUT, fixtures.extremeTheme());
  assert.equal(report.ok, false);
  assert.equal(
    report.issues.filter(propEq("reason", "invalid-input")).length,
    0,
    JSON.stringify(report.issues),
  );
});
