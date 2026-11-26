/** Resident Budget Ballots slot inventory and shipped fixture outcomes. */

import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_INPUT,
  fixtures,
} from "../presets/ResidentBudgetBallots/ResidentBudgetBallots.fixtures";
import { ConsentReturnBallotShelfFixtures } from "./ConsentReturnBallotShelfFixtures";

const { classic, patchTheme, render, report, slots, theme } =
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
  const hiddenTotals = new Set(
    slots(PRESET, {
      ...DEFAULT_INPUT,
      showTotals: false,
    }).map((slot) => {
      return slot.slotId;
    }),
  );
  assert.equal(hiddenTotals.has("projects.0.total"), false);
  assert.equal(hiddenTotals.has("abstained.total"), false);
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
  const denseIds = new Set(
    slots(PRESET, fixtures[2].input, slowStagger).map((slot) => {
      return slot.slotId;
    }),
  );
  assert.equal(denseIds.has("ballots.5.id"), true);
  assert.equal(denseIds.has("ballots.6.id"), false);
  assert.equal(denseIds.has("ballots.7.id"), false);
});

test("resident-budget-ballots classifies shipped fixtures honestly across Classic and curated faces", () => {
  const classicSource = classic();
  const curatedFaces = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
  fixtures.forEach((fixture) => {
    assert.equal(report(PRESET, fixture.input, classicSource).ok, true);
    assert.doesNotThrow(() => {
      return render(PRESET, fixture.input, classicSource, 150);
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
