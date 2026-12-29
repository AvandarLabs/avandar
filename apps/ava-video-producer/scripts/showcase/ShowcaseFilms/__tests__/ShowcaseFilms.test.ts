import assert from "node:assert/strict";
import test from "node:test";
import { DECISION_FORK_DENSE_INPUT } from "../../../../src/stock/presets/DecisionFork/DecisionFork.fixtures";
import { ShowcaseFilms } from "../ShowcaseFilms";

test("unknown IDs and unsafe render options cannot become render inputs", async () => {
  await assert.rejects(ShowcaseFilms.load({ id: "../.env.local" }));
  await assert.rejects(
    ShowcaseFilms.load({
      id: "stock-plexus-field",
      rawOptions: {
        accent: "url(https://example.com)",
      },
    }),
  );
  await assert.rejects(
    ShowcaseFilms.load({
      id: "avandar-home",
      rawOptions: { background: "#ffffff" },
    }),
  );
});

test("stock downloads carry the selected palette into the composition", async () => {
  const film = await ShowcaseFilms.load({
    id: "stock-plexus-field",
    rawOptions: {
      accent: "#ff0000",
      background: "#ffffff",
    },
  });
  assert.equal(film.kind, "stock");
  assert.equal(film.accent, "#ff0000");
  assert.equal(film.background, "#ffffff");
  assert.equal(film.frames, 180);
});

test("homepage captions can be hidden while plan captions, frame count and source stay unchanged", async () => {
  const film = await ShowcaseFilms.load({
    id: "avandar-home",
    rawOptions: { captions: false },
  });
  assert.equal(film.plan?.captions, true);
  assert.equal(film.showCaptions, false);
  assert.equal(film.frames, 590);
  assert.equal(film.source, "apps/ava-video-producer/storyboards/home.json");
});

test("the previous field grouping ID loads the canonical focus study", async () => {
  const previous = await ShowcaseFilms.load({ id: "field-grouping" });
  const canonical = await ShowcaseFilms.load({ id: "focus-handoff" });
  assert.equal(previous.id, canonical.id);
  assert.equal(previous.source, canonical.source);
  assert.deepEqual(previous.plan, canonical.plan);
  assert.deepEqual(previous.theme, canonical.theme);
});

test("configured stock exports retain the exact input, version and palette", async () => {
  const input = structuredClone(DECISION_FORK_DENSE_INPUT);
  input.branches[1].outcome = "Author approved result";
  const film = await ShowcaseFilms.load({
    id: "stock-decision-fork",
    rawOptions: {
      schemaVersion: 1,
      input,
      accent: "#aabbcc",
      background: "#112233",
    },
  });
  assert.equal(film.preset, "decision-fork");
  if (film.kind !== "stock" || film.preset !== "decision-fork") {
    throw new Error("Expected decision fork");
  }
  assert.equal(film.schemaVersion, 1);
  assert.deepEqual(film.input, input);
  assert.equal(film.accent, "#aabbcc");
  assert.equal(film.background, "#112233");
});

test("non-stock films reject input and schema version options", async () => {
  await assert.rejects(
    ShowcaseFilms.load({
      id: "title-study",
      rawOptions: { input: {} },
    }),
  );
  await assert.rejects(
    ShowcaseFilms.load({
      id: "motion-lab",
      rawOptions: { schemaVersion: 1 },
    }),
  );
});

test("an export snapshot stays fixed after the editor draft changes", async () => {
  const input = structuredClone(DECISION_FORK_DENSE_INPUT);
  const film = await ShowcaseFilms.load({
    id: "stock-decision-fork",
    rawOptions: { input },
  });
  input.branches[1].outcome = "Edited after export";
  if (film.kind !== "stock" || film.preset !== "decision-fork") {
    throw new Error("Expected decision fork");
  }
  assert.equal(film.input?.branches[1].outcome, "Return to the notebook");
  assert.ok(Object.isFrozen(film.input));
  assert.ok(Object.isFrozen(film.input?.branches));
  assert.ok(Object.isFrozen(film.input?.branches[1]));
});

test("a supplied incomplete stock input fails instead of borrowing sample fields", async () => {
  await assert.rejects(
    ShowcaseFilms.load({
      id: "stock-decision-fork",
      rawOptions: {
        input: { prompt: "Only a prompt" },
      },
    }),
    /branches/,
  );
  await assert.rejects(
    ShowcaseFilms.load({
      id: "stock-decision-fork",
      rawOptions: {
        input: DECISION_FORK_DENSE_INPUT,
        schemaVersion: 2,
      },
    }),
  );
});
