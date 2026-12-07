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
  { tempo: 1, frame: 105 },
  { tempo: 1.5, frame: 101 },
  { tempo: 2.2, frame: 99 },
  { tempo: 2.5, frame: 98 },
].forEach(({ tempo, frame }) => {
  test(`Portable Work Transfer refuses uncertified copy and cover travel at tempo ${tempo}`, () => {
    const patch = _createTravelPatch(tempo);
    const classic = exerciseBatch01Paint(REQUEST, [patch], frame, "classic");
    const coverX = classic
      .draw()
      .match(/data-folio-cover="true"[^>]* x="([^"]+)"/u)?.[1];
    // The first copy's label begins 48 units into the folio and crosses x=960.
    assert.ok(Number(coverX) + 48 + 84 > 960);
    const curated = exerciseBatch01Paint(
      REQUEST,
      [patch],
      frame,
      "figtree-studio",
    );
    assert.equal(curated.report.ok, false);
    ["copy", "cover"].forEach((variant) => {
      assert.partialDeepStrictEqual(
        curated.report.issues.find((issue) => {
          return issue.slotId === `artifacts.0.${variant}.label`;
        }),
        { reason: "unsupported-geometry", field: "input.artifacts.0.label" },
      );
    });
    assert.ok(
      Object.values(curated.report.layouts).some((layout) => {
        return layout.slot.slotId === "artifacts.0.original.label";
      }),
    );
    assert.throws(
      curated.draw,
      /artifacts\.0\.copy\.label: unsupported-geometry \(field artifacts\.0\.label\)/u,
    );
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
      /data-artifact-body="a" data-rough-box="3"><path d="M([\d.]+) ([\d.]+) L([\d.]+) ([\d.]+)/u,
    );
  assert.ok(edge);
  const [, rawLeft, rawLeftY, rawRight, rawRightY] = edge;
  const paperTopAtFirstGlyph =
    Number(rawLeftY) +
    ((89 - Number(rawLeft)) / (Number(rawRight) - Number(rawLeft))) *
      (Number(rawRightY) - Number(rawLeftY));
  assert.ok(paperTopAtFirstGlyph > 220 && paperTopAtFirstGlyph < 221);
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
