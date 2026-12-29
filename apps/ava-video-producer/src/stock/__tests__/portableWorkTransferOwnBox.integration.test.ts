import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { exerciseBatch01Paint } from "./batch01Paint.fixtures";
import type { VideoThemePatch } from "../../videoTheme/videoTheme.types";

const PRESET = "portable-work-transfer";
const REQUEST = {
  preset: PRESET,
  input: stockContracts[PRESET].defaultInput,
} as const;

function _createTravelPatch(tempo: number): VideoThemePatch {
  return {
    other: {
      video: {
        semantic: {
          motion: {
            tempo,
            easingProfile: "authored",
            travel: { easing: [1 / 3, 2, 2 / 3, 2] },
          },
        },
      },
    },
  };
}

[
  { tempo: 1, frame: 97 },
  { tempo: 1.5, frame: 92 },
  { tempo: 2.2, frame: 90 },
  { tempo: 2.5, frame: 89 },
].forEach(({ tempo, frame }) => {
  test(`Portable Work Transfer keeps copies and cover between the tools on a travel curve that overshoots at tempo ${tempo}`, () => {
    const patch = _createTravelPatch(tempo);
    (["classic", "figtree-studio"] as const).forEach((themeId) => {
      const stage = exerciseBatch01Paint(REQUEST, [patch], frame, themeId);
      assert.deepEqual(stage.report.issues, []);
      const coverX = Number(
        stage.draw().match(/data-folio-cover="true"[^>]* x="([^"]+)"/u)?.[1],
      );
      // On its way from the gap between the tools at 300 to Tool B at 492.
      assert.ok(coverX > 300 && coverX <= 492, `${themeId}: ${coverX}`);
      ["copy", "cover"].forEach((variant) => {
        assert.ok(
          Object.values(stage.report.layouts).some((layout) => {
            return layout.slot.slotId === `artifacts.0.${variant}.label`;
          }),
          `${themeId}: ${variant}`,
        );
      });
    });
  });
});

test("Portable Work Transfer refuses text on seeded rough paper and cover outlines", () => {
  const patch: VideoThemePatch = {
    other: {
      video: {
        semantic: {
          sketch: {
            box: { roughness: 3, bowing: 2, seed: 827, randomness: 4 },
          },
        },
      },
    },
  };
  const classic = exerciseBatch01Paint(REQUEST, [patch], 150, "classic");
  const edge = classic
    .draw()
    .match(
      /data-artifact-body="a" data-rough-box="3"><g><rect[^>]*><\/rect><g data-rough-shape="[\d.]+"><path d="M([\d.]+) ([\d.]+) L([\d.]+) ([\d.]+)/u,
    );
  assert.ok(edge);
  const [, rawLeft, rawLeftY, rawRight, rawRightY] = edge;
  const paperTopAtFirstGlyph =
    Number(rawLeftY) +
    ((89 - Number(rawLeft)) / (Number(rawRight) - Number(rawLeft))) *
      (Number(rawRightY) - Number(rawLeftY));
  assert.ok(paperTopAtFirstGlyph > 210 && paperTopAtFirstGlyph < 211.5);
  const curated = exerciseBatch01Paint(REQUEST, [patch], 150, "figtree-studio");
  assert.equal(curated.report.ok, false);
  [
    ["original.label", "label"],
    ["original.id", "id"],
    ["copy.label", "label"],
    ["copy.id", "id"],
    ["cover.label", "label"],
  ].forEach(([suffix, field]) => {
    assert.partialDeepStrictEqual(
      curated.report.issues.find((issue) => {
        return issue.slotId === `artifacts.0.${suffix}`;
      }),
      { reason: "unsupported-geometry", field: `input.artifacts.0.${field}` },
    );
  });
  assert.throws(
    curated.draw,
    /artifacts\.0\.original\.label: unsupported-geometry \(field artifacts\.0\.label\)/u,
  );
});
