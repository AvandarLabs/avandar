/** The count keeps its order, its places and its hold under every theme. */
import assert from "node:assert/strict";
import test from "node:test";
import { getBallotSceneFromFrame } from "../ballotScene/getBallotSceneFromFrame";
import {
  getBallotScheduleFromMotion,
  getSpanFromWave,
} from "../ballotScene/getBallotScheduleFromMotion";
import { assertScreenedMarks, getInkedShapes } from "./assertScreenedMarks";
import { getSharedBox } from "./ballotPaint";
import {
  drawBallots,
  getBallotFrame,
  getMotionFromThemeName,
  getQuarterFrames,
  getWritingArea,
  INPUTS,
  THEME_SOURCES,
  type BallotFrame,
} from "./ballotStage";

const THEME_NAMES = Object.keys(THEME_SOURCES);

THEME_NAMES.forEach((themeName) => {
  test(`every step waits for the one before it: ${themeName}`, () => {
    const motion = getMotionFromThemeName(themeName);
    [1, 2, 4, 8].forEach((numPapers) => {
      const schedule = getBallotScheduleFromMotion({ motion, numPapers });
      const last = numPapers - 1;
      const { mark, cast, sealedAt, open, extract, clear, settle } = schedule;
      Array.from({ length: numPapers }, (_, index) => {
        return index;
      }).forEach((index) => {
        assert.ok(
          getSpanFromWave({ wave: mark, index }).to <=
            getSpanFromWave({ wave: cast, index }).from,
        );
      });
      const castTo = getSpanFromWave({ wave: cast, index: last }).to;
      assert.equal(sealedAt, castTo);
      assert.ok(open.from - castTo >= 4, "the box rests shut");
      assert.ok(open.to <= extract.from);
      assert.equal(
        clear.from,
        getSpanFromWave({ wave: extract, index: last }).to,
      );
      assert.ok(clear.to <= settle.from);
      assert.ok(settle.step >= 0 && cast.step >= 0 && extract.step >= 0);
      assert.ok(
        schedule.settledAt + 12 <= 180 - motion.loopFade.graphic,
        "the result is held",
      );
    });
  });
});

THEME_NAMES.forEach((themeName) => {
  test(`no paper ever turns back: ${themeName}`, () => {
    const motion = getMotionFromThemeName(themeName);
    (["default", "mixed", "first-stacks", "changed"] as const).forEach(
      (name) => {
        const input = INPUTS[name];
        const scenes = getQuarterFrames({ from: 36, to: 168 }).map((frame) => {
          return getBallotSceneFromFrame({ frame, input, motion });
        });
        const { settle } = getBallotScheduleFromMotion({
          motion,
          numPapers: input.ballots.length,
        });
        scenes.slice(1).forEach((scene, position) => {
          const before = scenes[position];
          const frame = 36 + (position + 1) / 4;
          scene.residents.forEach(({ paper }, index) => {
            const previous = before.residents[index].paper;
            assert.ok(!paper || previous, `f${frame}: a cast paper is back`);
            assert.ok(!paper || !previous || paper.y >= previous.y - 1e-9);
          });
          assert.ok(scene.lid >= before.lid);
          assert.ok(scene.boxOpacity <= before.boxOpacity);
          scene.papers.forEach(({ rect, slot, waitingX }, index) => {
            const previous = before.papers[index]?.rect;
            if (!previous) {
              return;
            }
            // Up out of the box, then down into the lane. A cue can fall
            // between two samples, which then say nothing about either.
            const { from } = getSpanFromWave({ wave: settle, index });
            const drop = rect.y - previous.y;
            assert.ok(frame > from || drop <= 1e-9);
            assert.ok(frame - 0.25 < from || drop >= -1e-9);
            assert.ok(
              (rect.x - previous.x) * Math.sign(slot.x - waitingX) >= -1e-9,
            );
            assert.ok(
              Math.abs(slot.x - rect.x) <= Math.abs(slot.x - waitingX) + 1e-9,
            );
            assert.ok(rect.width >= previous.width - 1e-9);
          });
        });
      },
    );
  });
});

type Picture = { drawn: BallotFrame; label: string };

/** Asserts that no two texts meet and that no paper is on a heading. */
function _assertClearTexts({ drawn, label }: Readonly<Picture>): void {
  const { headings, tallyPapers, texts } = drawn;
  texts.forEach((text, index) => {
    texts.slice(index + 1).forEach((other) => {
      assert.ok(
        !getSharedBox(text, other),
        `${label}: ${text.label} is on ${other.label}`,
      );
    });
  });
  tallyPapers.forEach(({ key, ink }) => {
    headings.forEach((heading) => {
      assert.ok(
        !ink || !getSharedBox(ink, heading),
        `${label}: ${key} is on ${heading.label}`,
      );
    });
  });
}

/** Asserts that every ID is written on its own paper. */
function _assertWrittenPapers({ drawn, label }: Readonly<Picture>): void {
  drawn.paperTexts.forEach((text) => {
    const paper = drawn.tallyPapers.find(({ key }) => {
      return key === text.markers["data-ballot"];
    });
    assert.ok(paper);
    const { left, top, right, bottom } = text;
    assert.deepEqual(
      getSharedBox(text, getWritingArea(paper)),
      { left, top, right, bottom },
      `${label}: ${text.label} leaves its paper`,
    );
  });
}

/** Asserts that lane floors and symbols stay under papers, beside names. */
function _assertClearLanes({
  drawn: { shapes, headings, tallyPapers },
  label,
}: Readonly<Picture>): void {
  shapes
    .filter(({ markers }) => {
      return "data-tally" in markers || "data-abstentions" in markers;
    })
    .forEach(({ ink }) => {
      assert.ok(ink);
      [
        ...headings,
        ...tallyPapers.map((paper) => {
          return paper.ink ?? paper.sheet;
        }),
      ].forEach((other) => {
        assert.ok(!getSharedBox(ink, other), `${label}: a floor or symbol`);
      });
    });
}

THEME_NAMES.forEach((themeName) => {
  test(`texts, papers and lanes stay clear of each other: ${themeName}`, () => {
    // The studio fonts hold no Chinese, which the base refused as well.
    const names = themeName.endsWith("-studio")
      ? (["dense", "mixed", "changed"] as const)
      : (["dense", "mixed", "last-rows", "changed"] as const);
    names.forEach((name) => {
      [30, 80, 112, 121, 124, 127, 130, 133, 137, 141, 150].forEach((frame) => {
        const drawn = getBallotFrame({ frame, input: INPUTS[name], themeName });
        const picture = { drawn, label: `${name} f${frame}` };
        _assertClearTexts(picture);
        _assertWrittenPapers(picture);
        _assertClearLanes(picture);
      });
    });
  });
});

THEME_NAMES.forEach((themeName) => {
  test(`every ballot is counted and held to the loop fade: ${themeName}`, () => {
    const { loopFade } = getMotionFromThemeName(themeName);
    const lastFrame = 180 - loopFade.graphic - 1;
    const input = INPUTS.mixed;
    const held = drawBallots({ frame: lastFrame, input, themeName });
    assert.equal(
      drawBallots({ frame: lastFrame - 11, input, themeName }),
      held,
    );
    assert.deepEqual(
      getBallotFrame({ frame: lastFrame - 11, input, themeName }).counts,
      [3, 1, 2, 2],
    );
  });
});

THEME_NAMES.forEach((themeName) => {
  test(`marks stay private and arms stay short: ${themeName}`, () => {
    getQuarterFrames({ from: 18, to: 48 })
      .filter((frame) => {
        return frame % 1.5 === 0;
      })
      .forEach((frame) => {
        const { shapes } = getBallotFrame({
          frame,
          input: INPUTS.mixed,
          themeName,
        });
        assertScreenedMarks({ shapes, label: `f${frame}` });
        getInkedShapes({ shapes, marker: "data-ballot-hand" }).forEach(
          ({ shape }) => {
            assert.ok(
              Math.hypot(shape.right - shape.left, shape.bottom - shape.top) <=
                48,
              `f${frame}: an arm wanders`,
            );
          },
        );
      });
  });
});

test("totals keep the theme's own size while their row has room", () => {
  const getSizes = (themeName: string) => {
    return [
      ...drawBallots({ frame: 150, input: INPUTS.default, themeName }).matchAll(
        /font-size="(\d+(?:\.\d+)?)"[^>]*>(?:<[^>]*>)?[012]</g,
      ),
    ].map(([, size]) => {
      return Number(size);
    });
  };
  assert.deepEqual(getSizes("classic"), [20, 20, 20]);
  assert.deepEqual(getSizes("font-step-2xl-at-36"), [36, 36, 36]);
  assert.deepEqual(getSizes("font-step-2xl-at-40"), [40, 40, 40]);
  assert.deepEqual(getSizes("font-step-2xl-at-96"), [45, 45, 45]);
});
