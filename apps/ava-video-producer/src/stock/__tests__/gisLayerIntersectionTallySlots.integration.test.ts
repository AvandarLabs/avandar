import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { VideoThemePresets } from "../../videoTheme/VideoThemePresets/VideoThemePresets";
import { gisLayerIntersectionTallyContract } from "../presets/GisLayerIntersectionTally/GisLayerIntersectionTally.contract";
import {
  changedInput,
  DEFAULT_INPUT,
  denseInput,
  fixtures,
  minimumInput,
} from "../presets/GisLayerIntersectionTally/GisLayerIntersectionTally.fixtures";
import { inputSchema } from "../presets/GisLayerIntersectionTally/GisLayerIntersectionTally.schema";
import { SupportAllocationAlignmentGisFixtures } from "./SupportAllocationAlignmentGisFixtures";

const PRESET = "gis-layer-intersection-tally" as const;

test("gis-layer-intersection-tally contract keeps inputSchema identity and exact slot inventories", () => {
  assert.equal(
    gisLayerIntersectionTallyContract.textLayout.structuralSchema,
    inputSchema,
  );
  assert.equal(fixtures.length, 4);
  const minimumIds = SupportAllocationAlignmentGisFixtures.slots(
    PRESET,
    minimumInput,
  ).map(prop("slotId"));
  assert.equal(minimumIds.length, 14);
  assert.ok(minimumIds.includes("copy.intersection"));
  assert.ok(!minimumIds.includes("copy.difference"));
  assert.ok(minimumIds.includes("copy.members"));
  assert.ok(!minimumIds.includes("copy.households"));
  const changedIds = SupportAllocationAlignmentGisFixtures.slots(
    PRESET,
    changedInput,
  ).map(prop("slotId"));
  assert.equal(changedIds.length, 20);
  assert.ok(changedIds.includes("copy.difference"));
  assert.ok(!changedIds.includes("copy.intersection"));
  assert.ok(changedIds.includes("copy.households"));
  assert.ok(!changedIds.includes("copy.members"));
});

test("minimum gis-layer-intersection-tally fixture passes across curated face and weight pairs", () => {
  const faces = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
  const weights = [400, 500, 600, 700] as const;
  faces.forEach((face) => {
    weights.forEach((weight) => {
      const theme = SupportAllocationAlignmentGisFixtures.patchDataText({
        font: face,
        weight,
      });
      const report = SupportAllocationAlignmentGisFixtures.report(
        PRESET,
        minimumInput,
        theme,
      );
      assert.equal(
        report.ok,
        true,
        `minimum failed under ${face}/${weight}: ${JSON.stringify(report.issues)}`,
      );
    });
  });
});

test("default, changed, and dense GIS fixtures honestly reject traveling badge occlusion and CJK", () => {
  const theme = SupportAllocationAlignmentGisFixtures.theme("figtreeStudio");
  const defaultReport = SupportAllocationAlignmentGisFixtures.report(
    PRESET,
    DEFAULT_INPUT,
    theme,
  );
  assert.equal(defaultReport.ok, false);
  assert.ok(
    defaultReport.issues.some((issue) => {
      return issue.slotId === "households.1.badge";
    }),
    JSON.stringify(defaultReport.issues),
  );
  const changedReport = SupportAllocationAlignmentGisFixtures.report(
    PRESET,
    changedInput,
    theme,
  );
  assert.equal(changedReport.ok, false);
  assert.ok(
    changedReport.issues.some((issue) => {
      return issue.slotId === "households.0.badge";
    }),
    JSON.stringify(changedReport.issues),
  );
  const denseReport = SupportAllocationAlignmentGisFixtures.report(
    PRESET,
    denseInput,
    theme,
  );
  assert.equal(denseReport.ok, false);
});

test("classic theme admits all four shipped GIS fixtures without false failures", () => {
  const classic = VideoThemePresets.getSourceById("classic");
  fixtures.forEach(({ id, input }) => {
    const report = SupportAllocationAlignmentGisFixtures.report(
      PRESET,
      input,
      classic,
    );
    assert.equal(
      report.ok,
      true,
      `classic ${id} failed: ${JSON.stringify(report.issues)}`,
    );
  });
});
