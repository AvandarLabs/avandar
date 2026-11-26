/** Resident Budget Ballots slot inventory and shipped fixture outcomes. */

import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_VIDEO_THEME_SOURCE } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import {
  DEFAULT_INPUT,
  fixtures,
} from "../presets/ResidentBudgetBallots/ResidentBudgetBallots.fixtures";
import { ConsentReturnBallotShelfFixtures } from "./ConsentReturnBallotShelfFixtures";

const { patchTheme, render, report, slots, theme } =
  ConsentReturnBallotShelfFixtures;
const PRESET = "resident-budget-ballots";

test("resident-budget-ballots declares static, unfolded paper, tally, and optional total slots", () => {
  const defaultIds = slots(PRESET, DEFAULT_INPUT).map((slot) => {
    return slot.slotId;
  });
  assert.deepEqual(defaultIds, [
    "labels.example",
    "labels.choices",
    "labels.box",
    "labels.tally",
    "labels.unit",
    "closingNote",
    "ballots.0.id",
    "ballots.1.id",
    "ballots.2.id",
    "ballots.3.id",
    "projects.0.label",
    "projects.0.total",
    "projects.1.label",
    "projects.1.total",
    "labels.abstained",
    "abstained.total",
  ]);
  const hiddenTotals = slots(PRESET, {
    ...DEFAULT_INPUT,
    showTotals: false,
  }).map((slot) => {
    return slot.slotId;
  });
  assert.equal(hiddenTotals.includes("projects.0.total"), false);
  assert.equal(hiddenTotals.includes("abstained.total"), false);
});

test("resident-budget-ballots omits unfolded paper slots that never finish unfolding by frame 179", () => {
  const slowStagger = patchTheme({
    patch: {
      other: {
        video: {
          atomic: { stagger: { wide: 10 } },
          semantic: { motion: { stagger: { list: "$atomic.stagger.wide" } } },
        },
      },
    },
  });
  const denseIds = slots(PRESET, fixtures[2].input, slowStagger).map((slot) => {
    return slot.slotId;
  });
  assert.ok(denseIds.includes("ballots.5.id"));
  assert.equal(denseIds.includes("ballots.6.id"), false);
  assert.equal(denseIds.includes("ballots.7.id"), false);
});

test("resident-budget-ballots classifies shipped fixtures honestly across Classic and curated faces", () => {
  const curatedFaces = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
  fixtures.forEach((fixture) => {
    assert.equal(
      report(PRESET, fixture.input, DEFAULT_VIDEO_THEME_SOURCE).ok,
      true,
    );
    assert.doesNotThrow(() => {
      return render(PRESET, fixture.input, DEFAULT_VIDEO_THEME_SOURCE, 150);
    });
    curatedFaces.forEach((font) => {
      const source = theme(font);
      const checked = report(PRESET, fixture.input, source);
      assert.equal(checked.ok, false, `${fixture.id}/${font} must reject`);
      assert.throws(() => {
        return render(PRESET, fixture.input, source, 150);
      });
    });
  });
});
