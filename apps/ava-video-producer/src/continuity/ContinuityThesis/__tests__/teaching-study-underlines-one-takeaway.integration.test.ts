/*
 * The cues of the teaching underline study: two statements that are whole and
 * still from their first readable frame, and one line under each takeaway.
 */
import "../../../../tests/helpers/registerRemotionTestHooks";
import "./registerMarkHooks";
import assert from "node:assert/strict";
import test from "node:test";
import type { DrawnStatement, ThesisScene } from "./thesisStudy.fixtures";
// Loaded after the hooks register, so every renderer gets the test Remotion.
const {
  BUILT_IN_THEME_IDS,
  drawThesisMarkup,
  getCoverage,
  makeThesisScene,
  readStatements,
} = await import("./thesisStudy.fixtures");
const { getMarkInk, readRows } = await import("./thesisInk.fixtures");

/** The least strength at which words can be read, or almost be read. */
const READABLE = 0.9;
const FAINT = 0.02;
/** The film frames of the seam, and of each line's drawing. */
const SEAM = { from: 192, to: 209 };
/**
 * The frames between the statements. A single empty frame flickers, and the
 * check on finished films takes it for a drawing fault.
 */
const PAUSE = { from: 197, to: 201 };
const DRAWINGS = [
  { from: 95, to: 116 },
  { from: 287, to: 308 },
];

function _range({
  from,
  to,
  step = 1,
}: Readonly<{ from: number; to: number; step?: number }>): number[] {
  return Array.from({ length: (to - from) / step + 1 }, (_, index) => {
    return from + index * step;
  });
}

type SceneFrame = { scene: ThesisScene; frame: number };

function _read({ scene, frame }: Readonly<SceneFrame>): DrawnStatement[] {
  return readStatements(drawThesisMarkup({ scene, frame }));
}

/** The statement a frame holds, on a frame that holds only one. */
function _readOnly({ scene, frame }: Readonly<SceneFrame>): DrawnStatement {
  const statements = _read({ scene, frame });
  assert.equal(statements.length, 1, `f${frame}`);
  return statements[0];
}

const SCENES = BUILT_IN_THEME_IDS.map((themeId) => {
  return { themeId, scene: makeThesisScene({ themeId }) };
});

SCENES.forEach(({ themeId, scene }) => {
  test(`${themeId}: the first statement is whole from the first frame`, () => {
    _range({ from: 0, to: 191 }).forEach((frame) => {
      const { strengths } = _readOnly({ scene, frame });
      assert.equal(strengths.length, 4);
      assert.ok(
        strengths.every((strength) => {
          return strength === 1;
        }),
        `f${frame}: ${strengths}`,
      );
    });
    assert.equal(
      _readOnly({ scene, frame: 0 }).root.outerHTML,
      _readOnly({ scene, frame: 94 }).root.outerHTML,
    );
  });
});

SCENES.forEach(({ themeId, scene }) => {
  test(`${themeId}: the second statement stands still before its line`, () => {
    const first = _readOnly({ scene, frame: 210 });
    assert.ok(Math.min(...first.strengths) >= READABLE);
    _range({ from: 211, to: 286 }).forEach((frame) => {
      assert.equal(
        _readOnly({ scene, frame }).root.outerHTML,
        first.root.outerHTML,
        `f${frame}`,
      );
    });
  });
});

SCENES.forEach(({ themeId, scene }) => {
  test(`${themeId}: each line starts on its cue and lands on time`, () => {
    DRAWINGS.forEach(({ from, to }) => {
      const read = (frame: number) => {
        return getCoverage(_readOnly({ scene, frame }));
      };
      [from - 1, from - 0.25].forEach((frame) => {
        assert.equal(read(frame), 0, `f${frame}`);
      });
      const middle = read(from + 11);
      assert.ok(middle >= 0.25 && middle <= 0.75, `${middle} at the middle`);
      assert.equal(read(to), 1);
      const [row] = readRows({
        scene,
        statement: _readOnly({ scene, frame: from }),
        leads: true,
      }).filter(({ mark }) => {
        return mark;
      });
      assert.ok(read(from) * row.box.width >= 1, "nothing on the cue");
      _range({ from, to, step: 0.25 }).reduce((before, frame) => {
        const covered = read(frame);
        assert.ok(covered >= before, `f${frame} runs back`);
        return covered;
      }, 0);
    });
  });
});

SCENES.forEach(({ themeId, scene }) => {
  test(`${themeId}: a finished line ends under its last letter`, () => {
    DRAWINGS.forEach(({ to }) => {
      const rows = readRows({
        scene,
        statement: _readOnly({ scene, frame: to }),
        leads: true,
      }).filter(({ mark }) => {
        return mark;
      });
      assert.equal(rows.length, 1);
      const line = getMarkInk(rows[0]);
      const { left, width } = rows[0].box;
      assert.ok(Math.abs(line.end - left - width) <= 4, `${line.end}`);
      assert.ok(Math.abs(line.left - left) <= 4, `${line.left}`);
    });
  });
});

SCENES.forEach(({ themeId, scene }) => {
  test(`${themeId}: no word moves while a line is drawn`, () => {
    DRAWINGS.forEach(({ from, to }) => {
      const place = (frame: number) => {
        return _readOnly({ scene, frame }).root.outerHTML.replace(
          /<svg data-mark="[^"]*"><\/svg>/gu,
          "",
        );
      };
      const before = place(from - 1);
      _range({ from, to }).forEach((frame) => {
        assert.equal(place(frame), before, `f${frame}`);
      });
    });
  });
});

SCENES.forEach(({ themeId, scene }) => {
  test(`${themeId}: one statement at most is seen across the seam`, () => {
    _range({ ...SEAM, step: 0.25 }).forEach((frame) => {
      const [leaving, coming] = _read({ scene, frame }).map(({ strengths }) => {
        return Math.max(...strengths);
      });
      assert.ok(Math.min(leaving, coming) <= FAINT, `f${frame}`);
      if (frame >= PAUSE.from) {
        assert.equal(leaving, 0, `old words at f${frame}`);
      }
      if (frame <= PAUSE.to) {
        assert.equal(coming, 0, `new words at f${frame}`);
      }
    });
    assert.equal(_read({ scene, frame: 192 })[0].strengths[0], 1);
  });
});

test("the line fades out together with the words it belongs to", () => {
  const scene = makeThesisScene();
  _range(SEAM).forEach((frame) => {
    const [leaving, coming] = _read({ scene, frame });
    assert.equal(getCoverage(leaving), 1);
    assert.equal(new Set(leaving.strengths).size, 1, `f${frame}`);
    assert.equal(getCoverage(coming), 0);
  });
});

test("the takeaway is the largest text of its statement", () => {
  BUILT_IN_THEME_IDS.forEach((themeId) => {
    const scene = makeThesisScene({ themeId });
    const { stage } = scene.theme.semantic.text;
    const rows = readRows({
      scene,
      statement: _readOnly({ scene, frame: 94 }),
      leads: true,
    });
    assert.deepEqual(
      rows.map(({ fontSize }) => {
        return fontSize;
      }),
      [
        stage.thesisEmphasis.fontSize,
        stage.thesisEmphasis.fontSize,
        stage.thesis.fontSize,
      ],
    );
  });
});

test("without annotations the same words stand in the same place", () => {
  BUILT_IN_THEME_IDS.forEach((themeId) => {
    const scenes = [true, false].map((annotations) => {
      return makeThesisScene({ themeId, annotations });
    });
    _range({ from: 0, to: 401, step: 1 }).forEach((frame) => {
      const [drawn, plain] = scenes.map((scene) => {
        return _read({ scene, frame }).map((statement) => {
          return {
            marks: getCoverage(statement),
            words: statement.root.outerHTML.replace(
              /<svg data-mark="[^"]*"><\/svg>/gu,
              "",
            ),
          };
        });
      });
      plain.forEach(({ marks, words }, index) => {
        assert.equal(marks, 0, `f${frame}`);
        assert.equal(words, drawn[index].words, `f${frame}`);
      });
    });
  });
});

test("the line keeps the theme's seed and roughness", () => {
  const { theme, ...scene } = makeThesisScene();
  const [mark] = _readOnly({ scene: { theme, ...scene }, frame: 150 }).marks;
  assert.equal(mark.seed, theme.components.Underline.seed);
  assert.equal(mark.roughness, theme.semantic.sketch.annotation.roughness);
});
