/** Charge Reference Alignment slot inventory and shipped fixture outcomes. */

import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { chargeReferenceAlignmentContract } from "../presets/ChargeReferenceAlignment/ChargeReferenceAlignment.contract";
import {
  CHANGED_INPUT,
  DEFAULT_INPUT,
  DENSE_INPUT,
  fixtures,
  MINIMUM_INPUT,
} from "../presets/ChargeReferenceAlignment/ChargeReferenceAlignment.fixtures";
import { inputSchema } from "../presets/ChargeReferenceAlignment/ChargeReferenceAlignment.schema";
import { SupportAllocationAlignmentGisFixtures } from "./SupportAllocationAlignmentGisFixtures";

const PRESET = "charge-reference-alignment" as const;

test("charge-reference-alignment contract keeps inputSchema identity and declares exact slot inventories", () => {
  assert.equal(
    chargeReferenceAlignmentContract.textLayout.structuralSchema,
    inputSchema,
  );
  const matchedIds = SupportAllocationAlignmentGisFixtures.slots(
    PRESET,
    DEFAULT_INPUT,
  ).map(prop("slotId"));
  assert.equal(matchedIds.length, 26);
  assert.ok(matchedIds.includes("copy.matched"));
  assert.ok(!matchedIds.includes("copy.unmatched"));
  assert.ok(matchedIds.includes("copy.difference"));
  assert.ok(matchedIds.includes("comparison.difference"));
  const unmatchedIds = SupportAllocationAlignmentGisFixtures.slots(
    PRESET,
    CHANGED_INPUT,
  ).map(prop("slotId"));
  assert.equal(unmatchedIds.length, 24);
  assert.ok(unmatchedIds.includes("copy.unmatched"));
  assert.ok(!unmatchedIds.includes("copy.matched"));
  assert.ok(!unmatchedIds.includes("copy.difference"));
  assert.ok(!unmatchedIds.includes("comparison.difference"));
  const hiddenDiffIds = SupportAllocationAlignmentGisFixtures.slots(PRESET, {
    ...DEFAULT_INPUT,
    showDifference: false,
  }).map(prop("slotId"));
  assert.equal(hiddenDiffIds.length, 24);
  assert.ok(!hiddenDiffIds.includes("copy.difference"));
});

test("all four shipped charge-reference-alignment fixtures pass across curated face and weight pairs", () => {
  const faces = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
  const weights = [400, 500, 600, 700] as const;
  const shipped = [
    ["default", DEFAULT_INPUT],
    ["minimum", MINIMUM_INPUT],
    ["dense", DENSE_INPUT],
    ["changed", CHANGED_INPUT],
  ] as const;
  assert.equal(fixtures.length, shipped.length);
  faces.forEach((face) => {
    weights.forEach((weight) => {
      const theme = SupportAllocationAlignmentGisFixtures.patchDataText({
        font: face,
        weight,
      });
      shipped.forEach(([id, input]) => {
        const report = SupportAllocationAlignmentGisFixtures.report(
          PRESET,
          input,
          theme,
        );
        assert.equal(
          report.ok,
          true,
          `${id} failed under ${face}/${weight}: ${JSON.stringify(report.issues)}`,
        );
      });
    });
  });
});

test("classic theme admits dense and CJK charge alignment inputs without false failures", () => {
  const classicTheme = SupportAllocationAlignmentGisFixtures.classic();
  const cjkInput = {
    ...DENSE_INPUT,
    invoice: {
      ...DENSE_INPUT.invoice,
      procedureCode: "界".repeat(14),
      providerKey: "界".repeat(22),
      payerKey: "界".repeat(22),
      periodLabel: "界".repeat(20),
    },
    reference: {
      ...DENSE_INPUT.reference,
      procedureCode: "界".repeat(14),
      providerKey: "界".repeat(22),
      payerKey: "界".repeat(22),
      periodLabel: "界".repeat(20),
    },
  };
  const report = SupportAllocationAlignmentGisFixtures.report(
    PRESET,
    cjkInput,
    classicTheme,
  );
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  assert.equal(
    makeResolvedVideoThemeFromSource(classicTheme).semantic.sketch.box
      .roughness,
    0,
  );
  assert.doesNotThrow(() => {
    return SupportAllocationAlignmentGisFixtures.render(
      PRESET,
      cjkInput,
      classicTheme,
      150,
    );
  });
});

test("charge-reference-alignment renders hidden difference toggles cleanly and rejects CJK literal data", () => {
  const hiddenDiff = { ...DEFAULT_INPUT, showDifference: false };
  [
    SupportAllocationAlignmentGisFixtures.classic(),
    SupportAllocationAlignmentGisFixtures.theme(),
  ].forEach((source) => {
    const markup = SupportAllocationAlignmentGisFixtures.render(
      PRESET,
      hiddenDiff,
      source,
      150,
    );
    assert.doesNotMatch(markup, /data-difference-minor=/);
  });
  const literalCjk = {
    ...DEFAULT_INPUT,
    invoice: { ...DEFAULT_INPUT.invoice, procedureCode: "界" },
  };
  assert.throws(() => {
    return SupportAllocationAlignmentGisFixtures.render(
      PRESET,
      literalCjk,
      SupportAllocationAlignmentGisFixtures.theme(),
      150,
    );
  }, /invoice\.procedureCode/);
});
