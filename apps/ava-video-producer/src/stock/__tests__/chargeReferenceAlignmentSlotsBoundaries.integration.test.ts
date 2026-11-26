import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import {
  DEFAULT_INPUT,
  DENSE_INPUT,
} from "../presets/ChargeReferenceAlignment/ChargeReferenceAlignment.fixtures";
import { SupportAllocationAlignmentGisFixtures } from "./SupportAllocationAlignmentGisFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";

const PRESET = "charge-reference-alignment" as const;

function _patchCornerScale(scale: number): VideoThemeSource {
  return SupportAllocationAlignmentGisFixtures.patchTheme({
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
  return SupportAllocationAlignmentGisFixtures.patchTheme({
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
  const monoReport = SupportAllocationAlignmentGisFixtures.report(
    PRESET,
    boundaryInput,
    SupportAllocationAlignmentGisFixtures.theme("jetbrainsMono", 3.8),
  );
  assert.equal(monoReport.ok, true, JSON.stringify(monoReport.issues));
  const figtreeReport = SupportAllocationAlignmentGisFixtures.report(
    PRESET,
    boundaryInput,
    SupportAllocationAlignmentGisFixtures.theme("figtreeStudio", 3.8),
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
  const interReport = SupportAllocationAlignmentGisFixtures.report(
    PRESET,
    boundaryInput,
    SupportAllocationAlignmentGisFixtures.theme("inter", 3.8),
  );
  assert.equal(interReport.ok, false);
  assert.ok(
    interReport.issues.some(propEq("slotId", "copy.invoice")),
    JSON.stringify(interReport.issues),
  );
});

test("obstacle-free text-to-text clearance rejects wrapped copy.procedure overlapping copy.provider", () => {
  const spacedTheme = SupportAllocationAlignmentGisFixtures.patchDataText({
    font: "figtreeStudio",
    lineHeight: 3.2,
    letterSpacing: 0.25,
  });
  const controlInput = {
    ...DEFAULT_INPUT,
    copy: { ...DEFAULT_INPUT.copy, procedure: "Proc" },
  };
  const controlReport = SupportAllocationAlignmentGisFixtures.report(
    PRESET,
    controlInput,
    spacedTheme,
  );
  assert.equal(controlReport.ok, true, JSON.stringify(controlReport.issues));
  const collidingInput = {
    ...DEFAULT_INPUT,
    copy: { ...DEFAULT_INPUT.copy, procedure: "WWWWWWWW WWWWWWW" },
  };
  const collidingReport = SupportAllocationAlignmentGisFixtures.report(
    PRESET,
    collidingInput,
    spacedTheme,
  );
  assert.equal(collidingReport.ok, false);
  assert.ok(
    collidingReport.issues.some((issue) => {
      return (
        issue.slotId === "copy.procedure" && issue.reason === "height-overflow"
      );
    }),
    JSON.stringify(collidingReport.issues),
  );
});

test("rounded chip corners additively inset literal-data window bounds", () => {
  const sharpSlots = SupportAllocationAlignmentGisFixtures.slots(
    PRESET,
    DENSE_INPUT,
    _patchCornerScale(0),
  );
  const pillSlots = SupportAllocationAlignmentGisFixtures.slots(
    PRESET,
    DENSE_INPUT,
    _patchCornerScale(6),
  );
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
  const boxReport = SupportAllocationAlignmentGisFixtures.report(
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

test("rough shape sketch profiles attribute sketch.shape to ruler and bracket slots", () => {
  const shapeReport = SupportAllocationAlignmentGisFixtures.report(
    PRESET,
    DEFAULT_INPUT,
    _patchRoughSketch("shape"),
  );
  assert.equal(shapeReport.ok, false);
  ["rulers.0.amount", "comparison.difference"].forEach((slotId) => {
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
});
