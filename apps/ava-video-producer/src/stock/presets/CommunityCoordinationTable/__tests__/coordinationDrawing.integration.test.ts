import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { assertFollowsSentinelTheme } from "../../PrivateCaseConversation/__tests__/assertFollowsSentinelTheme";
import {
  COORDINATION_INPUTS,
  COORDINATION_STAGE,
  getCoordinationInput,
} from "./coordinationStage";

/** Before the tap, the prompt, the marker in the air, and the result. */
const FRAMES = [24, 33, 40, 48, 49, 77, 104, 105, 108, 150];

["default", "dense", "changed"].forEach((id) => {
  test(`no part of the ${id} table keeps a value of Classic under another theme`, () => {
    const input = COORDINATION_INPUTS.find(propEq("id", id))?.input;
    assertFollowsSentinelTheme({
      request: {
        preset: "community-coordination-table",
        schemaVersion: 1,
        input: input!,
      },
      frames: FRAMES,
      marks: [
        "data-map-key",
        "data-prompt-light",
        "data-team-rod",
        "data-transit-sign",
        ...(id === "changed" ? [] : ["data-open-place-key"]),
      ],
    });
  });
});

/** The lines this preset paints around the people and in a waiting row. */
const DRAWN_LINES = [
  "data-community-arm",
  "data-community-rod",
  "data-team-arm",
  "data-team-rod",
  "data-transit-sign",
];

test("arms, rods and the lifted sign are drawn by hand where a theme asks", () => {
  const input = getCoordinationInput("default");
  ["classic", "wildest-lines"].forEach((themeName) => {
    const markup = COORDINATION_STAGE.draw({ input, frame: 77, themeName });
    DRAWN_LINES.forEach((name) => {
      const paths = [
        ...markup.matchAll(new RegExp(`<path\\b[^>]*\\b${name}\\b[^>]*>`, "g")),
      ].map(([tag]) => {
        return tag.match(/\sd="([^"]+)"/)?.[1] ?? "";
      });
      assert.ok(paths.length > 0, `${themeName} ${name} is painted`);
      paths.forEach((d) => {
        // Only a line that is drawn by hand has curves.
        assert.equal(d.includes("C"), themeName !== "classic", name);
      });
    });
  });
});

/** How opaque each filled disc is that lights up a whole place. */
function _getWashes(markup: string): number[] {
  const light = markup.slice(markup.indexOf("<g data-prompt-light="));
  return [...light.matchAll(/<circle\b[^>]*\sr="25"[^>]*>/g)].flatMap(
    ([disc]) => {
      const isFilled = /\sfill="#/.test(disc);
      const opacity = disc.match(/\sfill-opacity="([^"]+)"/)?.[1] ?? "1";
      return isFilled ? [Number(opacity)] : [];
    },
  );
}

test("the light on a place stays a faint wash where lines are drawn by hand", () => {
  const input = getCoordinationInput("occupied-target");
  const [smooth, ...drawnByHand] = [
    "classic",
    "rough-lines",
    "wildest-lines",
  ].map((themeName) => {
    return _getWashes(
      COORDINATION_STAGE.draw({ input, frame: 44, themeName }),
    )[0];
  });
  assert.ok(smooth > 0 && smooth < 0.5, `${smooth}`);
  assert.deepEqual(drawnByHand, [smooth, smooth]);
});
