/** Band, reference and interpretation follow each other at every tempo. */
import assert from "node:assert/strict";
import test from "node:test";
import { mountReportInDom } from "../../ReportPageBind/__tests__/mountReportInDom";
import { getMarkedShapes } from "../../RevisionRestore/__tests__/SvgInk";
import {
  FINISHING_THEME_NAMES,
  getFrames,
  getLoopFadeFrame,
  THEME_NAMES,
} from "../../RevisionRestore/__tests__/themeStage";
import {
  drawUncertainty,
  getAxisX,
  getUncertaintyInk,
  INPUTS,
  makeUncertaintyElement,
} from "./uncertaintyStage";

type Options = Parameters<typeof getUncertaintyInk>[0];

/** How far a hand-drawn line may stray from the edge it follows. */
const STRAY = 1.5;

/** The box around everything painted under one marker. */
function _getBounds({ marker, ...options }: Options & { marker: string }) {
  const shapes = getMarkedShapes({ ink: getUncertaintyInk(options), marker });
  return shapes.length === 0
    ? undefined
    : {
        left: Math.min(
          ...shapes.map(({ left }) => {
            return left;
          }),
        ),
        right: Math.max(
          ...shapes.map(({ right }) => {
            return right;
          }),
        ),
        top: Math.min(
          ...shapes.map(({ top }) => {
            return top;
          }),
        ),
        bottom: Math.max(
          ...shapes.map(({ bottom }) => {
            return bottom;
          }),
        ),
      };
}

function _hasText({ label, ...options }: Options & { label: string }): boolean {
  return getUncertaintyInk(options).texts.some((text) => {
    return text.label === label;
  });
}

/** Where the default input's bounds stand. */
const BOUNDS = { left: getAxisX({ value: 3 }), right: getAxisX({ value: 8 }) };

function _assertOrder(themeName: string): void {
  const { interpretation, reference } = INPUTS.default;
  const name = reference!.label;
  const blade = "reference-blade";
  const band = _getBounds({ frame: 86, themeName, marker: "interval-band" })!;
  assert.ok(Math.abs(band.left - BOUNDS.left) <= STRAY + 1e-6);
  assert.ok(Math.abs(band.right - BOUNDS.right) <= STRAY + 1e-6);
  [38, 60, 86].forEach((frame) => {
    assert.equal(_getBounds({ frame, themeName, marker: blade }), undefined);
    assert.equal(_hasText({ frame, themeName, label: name }), false);
  });
  assert.ok(_getBounds({ frame: 87, themeName, marker: blade }));
  assert.ok(_hasText({ frame: 87, themeName, label: name }));
  [87, 100, 111].forEach((frame) => {
    const options = { frame, themeName, label: interpretation };
    assert.equal(_hasText(options), false);
  });
  assert.ok(_hasText({ frame: 112, themeName, label: interpretation }));
  assert.deepEqual(
    _getBounds({ frame: 111, themeName, marker: blade }),
    _getBounds({ frame: 150, themeName, marker: blade }),
  );
}

/** Asserts that a move never backs up and never passes its end. */
function _assertOneWay(themeName: string): void {
  // A hand-drawn line changes a little as it is drawn.
  const slack = themeName.endsWith("-lines") ? 2 * STRAY : 1e-6;
  getFrames({ from: 37.75, to: 112, step: 0.25 }).reduce(
    (previous, frame) => {
      const options = { frame, themeName };
      const band = _getBounds({ ...options, marker: "interval-band" });
      const blade = _getBounds({ ...options, marker: "reference-blade" });
      if (band) {
        assert.ok(band.left >= BOUNDS.left - slack, `f${frame}`);
        assert.ok(band.right <= BOUNDS.right + slack, `f${frame}`);
      }
      const size = {
        width: band ? band.right - band.left : 0,
        height: blade ? blade.bottom - blade.top : 0,
      };
      assert.ok(size.width >= previous.width - slack, `band f${frame}`);
      assert.ok(size.height >= previous.height - slack, `blade f${frame}`);
      return size;
    },
    { width: 0, height: 0 },
  );
}

THEME_NAMES.forEach((themeName) => {
  test(`band, reference and interpretation keep their order under ${themeName}`, () => {
    _assertOrder(themeName);
  });

  test(`band and blade only ever grow, and never past their ends, under ${themeName}`, () => {
    _assertOneWay(themeName);
  });
});

test("a curve that overshoots still lands on the last frame of each move", () => {
  const themeName = "overshooting-travel";
  const getSizes = (frames: readonly [number, number]) => {
    return frames.map((frame) => {
      const options = { frame, themeName };
      const band = _getBounds({ ...options, marker: "interval-band" })!;
      const blade = _getBounds({ ...options, marker: "reference-blade" });
      return {
        band: band.right - band.left,
        blade: blade ? blade.bottom - blade.top : 0,
      };
    });
  };
  const [beforeBand, landedBand] = getSizes([85, 86]);
  assert.ok(beforeBand.band < landedBand.band - 1e-6);
  const [beforeBlade, landedBlade] = getSizes([110, 111]);
  assert.ok(beforeBlade.blade < landedBlade.blade - 1e-6);
});

FINISHING_THEME_NAMES.forEach((themeName) => {
  test(`the finished picture is at rest 12 frames before the loop fade under ${themeName}`, () => {
    const fadeAt = getLoopFadeFrame({
      themeName,
      presetId: "uncertainty-unfold",
    });
    ["default", "changed"].forEach((inputName) => {
      const held = drawUncertainty({
        frame: fadeAt - 12,
        inputName,
        themeName,
      });
      getFrames({ from: fadeAt - 11, to: fadeAt }).forEach((frame) => {
        assert.equal(
          drawUncertainty({ frame, inputName, themeName }),
          held,
          `f${frame}`,
        );
      });
    });
  });
});

/** Forward, backward and scattered seeks across every cue. */
const SEEKS = [
  12, 36, 38, 60, 83.5, 86, 87, 111, 112, 150, 179, 112, 111, 86, 43, 0, 120,
  70.25, 167, 38, 86.75,
];

test("one mounted clip seeks to the same picture as a fresh drawing", async (context) => {
  const clip = mountReportInDom(context);
  const visits = ["classic", "slow-tempo", "wildest-lines"].flatMap(
    (themeName) => {
      return ["default", "changed", "longest words"].flatMap((inputName) => {
        return SEEKS.map((frame) => {
          return { themeName, inputName, frame };
        });
      });
    },
  );
  await visits.reduce(async (previous, visit) => {
    await previous;
    const element = makeUncertaintyElement(visit);
    assert.equal(
      await clip.draw(element),
      await clip.drawFresh(element),
      JSON.stringify(visit),
    );
  }, Promise.resolve());
});
