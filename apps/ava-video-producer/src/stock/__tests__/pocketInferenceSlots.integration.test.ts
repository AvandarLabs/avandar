/** Pocket Inference slot inventory and shipped fixture outcomes. */

import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { DEFAULT_VIDEO_THEME_SOURCE } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import {
  DEFAULT_INPUT,
  fixtures,
} from "../presets/PocketInference/PocketInference.fixtures";
import { JournalParameterOfflinePocketFixtures } from "./JournalParameterOfflinePocketFixtures";

const { render, report, slots, theme } = JournalParameterOfflinePocketFixtures;

test("pocket-inference declares every copy, cartridge, input, and response slot", () => {
  const defaultIds = slots("pocket-inference", DEFAULT_INPUT).map(
    prop("slotId"),
  );
  assert.deepEqual(defaultIds, [
    "copy.device",
    "copy.boundary",
    "copy.example",
    "model.label",
    "model.detail",
    "input.label",
    "input.text",
    "response.label",
    "response.lines.0",
  ]);
  const denseIds = slots("pocket-inference", fixtures[2].input).map(
    prop("slotId"),
  );
  assert.ok(denseIds.includes("response.lines.2"));
  assert.deepEqual(
    slots("pocket-inference", { ...DEFAULT_INPUT, showLabels: false }),
    [],
  );
});

test("pocket-inference passes every shipped fixture across Classic and curated faces", () => {
  const sources = [
    DEFAULT_VIDEO_THEME_SOURCE,
    theme("figtreeStudio"),
    theme("inter"),
    theme("jetbrainsMono"),
  ];
  fixtures.forEach((fixture) => {
    sources.forEach((source) => {
      const checked = report("pocket-inference", fixture.input, source);
      assert.equal(checked.ok, true, `${fixture.id} must fit`);
    });
    [0, 26, 44, 150, 179].forEach((frame) => {
      assert.doesNotThrow(() => {
        return render(
          "pocket-inference",
          fixture.input,
          DEFAULT_VIDEO_THEME_SOURCE,
          frame,
        );
      });
    });
  });
});
