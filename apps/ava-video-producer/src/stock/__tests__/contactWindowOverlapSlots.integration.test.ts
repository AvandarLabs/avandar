/** Contact Window Overlap declared slot inventory and fixture gating. */

import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_VIDEO_THEME_SOURCE } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { contactWindowOverlapContract } from "../presets/ContactWindowOverlap/ContactWindowOverlap.contract";
import {
  DEFAULT_INPUT,
  fixtures,
} from "../presets/ContactWindowOverlap/ContactWindowOverlap.fixtures";
import { inputSchema } from "../presets/ContactWindowOverlap/ContactWindowOverlap.schema";
import { CommunityMaterialComputeContactFixtures as harness } from "./CommunityMaterialComputeContactFixtures";

const PRESET = "contact-window-overlap";
const EXPECTED_DEFAULT_SLOTS = [
  "sceneLabel",
  "axis.venueLabel",
  "copy.denominator",
  "records.count",
  "investigationWindow.label",
  "axis.unitLabel",
  "axis.start",
  "axis.end",
  "records.0.label",
  "records.1.label",
  "records.2.label",
  "records.3.label",
  "ledger.0.label",
  "ledger.0.count",
  "ledger.1.label",
  "ledger.1.count",
  "ledger.2.label",
  "ledger.2.count",
  "copy.qualifier",
];

test("contact-window-overlap binds structuralSchema and declares all active slots", () => {
  assert.equal(
    contactWindowOverlapContract.textLayout.structuralSchema,
    inputSchema,
  );
  const defaultIds = harness.slots(PRESET, DEFAULT_INPUT).map((slot) => {
    return slot.slotId;
  });
  assert.deepEqual(defaultIds, EXPECTED_DEFAULT_SLOTS);
  const toggleIds = harness.slots(PRESET, fixtures[4].input).map((slot) => {
    return slot.slotId;
  });
  assert.deepEqual(
    toggleIds,
    EXPECTED_DEFAULT_SLOTS.filter((slotId) => {
      return !slotId.endsWith(".count") || slotId === "records.count";
    }),
  );
});

test("contact-window-overlap preserves Classic admission across every authored fixture", () => {
  fixtures.forEach((fixture) => {
    const report = harness.report(
      PRESET,
      fixture.input,
      DEFAULT_VIDEO_THEME_SOURCE,
    );
    assert.equal(report.ok, true, fixture.id);
  });
});

test("contact-window-overlap classifies curated-face fixtures honestly", () => {
  ["figtreeStudio", "inter", "jetbrainsMono"].forEach((font) => {
    const source = harness.theme(font);
    fixtures.forEach((fixture) => {
      const report = harness.report(PRESET, fixture.input, source);
      if (fixture.id === "changed" || fixture.id === "toggles") {
        assert.equal(report.ok, true, `${font}/${fixture.id}`);
      } else if (fixture.id === "dense") {
        assert.equal(report.ok, false, `${font}/${fixture.id}`);
        assert.ok(
          report.issues.some((issue) => {
            return issue.reason === "unsupported-sequence";
          }),
          `${font}/${fixture.id}`,
        );
      } else {
        assert.equal(report.ok, false, `${font}/${fixture.id}`);
        assert.ok(
          report.issues.some((issue) => {
            return (
              issue.slotId === "investigationWindow.label" &&
              issue.reason === "word-overflow"
            );
          }),
          `${font}/${fixture.id}`,
        );
      }
    });
  });
});
