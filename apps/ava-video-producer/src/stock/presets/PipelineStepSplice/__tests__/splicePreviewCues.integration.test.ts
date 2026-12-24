/** The preview opens after the caption has left and before the hold. */
import assert from "node:assert/strict";
import test from "node:test";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { getInk, INPUTS, MOTION_THEMES, readFrame } from "./spliceStage";

MOTION_THEMES.forEach((themeName) => {
  test(`nothing of the preview shows before the caption is gone under ${themeName}`, () => {
    (["default", "dense", "preview off"] as const).forEach((name) => {
      const seen = getQuarterFrames({ from: 84, to: 138 }).map((frame) => {
        const { ink, texts, markup } = readFrame({ name, frame, themeName });
        const panel = getInk({ ink, name: "data-preview" });
        const captions = texts.filter(({ label, y }) => {
          return label === INPUTS[name].editLabel && y > 150 && y < 290;
        });
        assert.ok(
          panel.length === 0 || captions.length === 0,
          `${name} f${frame}: caption and preview together`,
        );
        // Words never stand under the panel's open edge.
        const bottom = Math.max(
          0,
          ...panel.map((box) => {
            return box.bottom;
          }),
        );
        texts
          .filter(({ y }) => {
            return y > 430;
          })
          .forEach((text) => {
            assert.ok(
              text.bottom <= bottom,
              `${name} f${frame}: ${text.label}`,
            );
          });
        return markup.includes("data-preview=");
      });
      assert.equal(seen.at(-1), INPUTS[name].showPreview, name);
    });
  });
});

test("Classic opens the preview on f95 and has both values up by f116", () => {
  const { ink } = readFrame({ name: "default", frame: 94.75 });
  assert.deepEqual(getInk({ ink, name: "data-preview" }), []);
  const first = getInk({
    ink: readFrame({ name: "default", frame: 95 }).ink,
    name: "data-preview",
  });
  assert.ok(first[0].opacity >= 0.2);
  assert.equal(
    readFrame({ name: "default", frame: 116 }).markup,
    readFrame({ name: "default", frame: 150 }).markup,
  );
});
