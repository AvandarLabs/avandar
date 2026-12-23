/*
 * Which stock frame a beat draws. A held diagram is compared with the same
 * beat without a clock, on the frame that samples the same stock frame.
 */
import "../../../tests/helpers/registerRemotionTestHooks";
import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import apertureStudy from "../../../storyboards/explainers/study-aperture-detail.json";
import type { ContinuityBeat } from "../continuitySchema/continuitySchema";
// Loaded after the hooks register, so every renderer gets the test Remotion.
const { continuitySchema } =
  await import("../continuitySchema/continuitySchema");
const { ContinuityBeatView } = await import("./ContinuityBeatView");
const { VideoThemeScope } =
  await import("../../videoTheme/VideoThemeScope/VideoThemeScope");

type StockContent = Extract<ContinuityBeat["content"], { kind: "stock" }>;
type BeatOptions = {
  clock?: StockContent["clock"];
  transition?: Partial<ContinuityBeat["transition"]>;
};

/** The study's mapping beat with a still camera, so only its clock moves it. */
function _makeMappingBeat({
  clock,
  transition = {},
}: Readonly<BeatOptions>): ContinuityBeat {
  const beat = continuitySchema.parse(
    structuredClone(apertureStudy.shots[0].props),
  ).beats[1];
  assert.ok(beat.content.kind === "stock");
  return {
    ...beat,
    transition: { ...beat.transition, ...transition },
    content: { ...beat.content, camera: undefined, clock },
  };
}

/** The beat's diagram as drawn on one of its frames. */
function _drawDiagram(
  options: Readonly<BeatOptions & { frame: number }>,
): string {
  Object.assign(globalThis, { __testFrame: options.frame });
  const markup = renderToStaticMarkup(
    createElement(
      VideoThemeScope,
      { patches: [] },
      createElement(ContinuityBeatView, {
        beat: _makeMappingBeat(options),
        accent: "$color.accent",
      }),
    ),
  );
  return markup.slice(markup.indexOf("continuityContentGraphic"));
}

/** The frame on which a beat without a clock draws a stock frame. */
function _getUnheldFrame(stockFrame: number): number {
  return (stockFrame - 12) / 0.85;
}

const CLOCK = { holdFrame: 39, releaseAt: 24 };

test("a beat without a clock still draws the shared sample", () => {
  const drawn = _drawDiagram({ frame: 20 });
  assert.equal(drawn, _drawDiagram({ frame: 20 }));
  assert.notEqual(drawn, _drawDiagram({ frame: 40 }));
});

test("a held diagram draws its hold through the overlap, then plays on", () => {
  const held = _drawDiagram({ frame: _getUnheldFrame(39) });
  [0, 11.5, 23, 24].forEach((frame) => {
    assert.equal(_drawDiagram({ frame, clock: CLOCK }), held, `f${frame}`);
  });
  assert.equal(
    _drawDiagram({ frame: 44, clock: CLOCK }),
    _drawDiagram({ frame: _getUnheldFrame(56) }),
  );
});

[
  { name: "a 36-frame", transition: { frames: 36 }, overlap: 36 },
  { name: "a half-speed", transition: { motion: { speed: 0.5 } }, overlap: 48 },
].forEach(({ name, transition, overlap }) => {
  test(`${name} overlap holds the diagram until it has finished`, () => {
    const held = _drawDiagram({ frame: _getUnheldFrame(39) });
    assert.equal(
      _drawDiagram({ frame: overlap, clock: CLOCK, transition }),
      held,
    );
    assert.equal(
      _drawDiagram({ frame: overlap + 20, clock: CLOCK, transition }),
      _drawDiagram({ frame: _getUnheldFrame(56) }),
    );
  });
});

test("a shorter overlap keeps the authored release", () => {
  const transition = { motion: { speed: 2 } };
  assert.equal(
    _drawDiagram({ frame: 24, clock: CLOCK, transition }),
    _drawDiagram({ frame: _getUnheldFrame(39) }),
  );
});
