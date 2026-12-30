import assert from "node:assert/strict";
import test from "node:test";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { listFaintWords } from "../../GroupedValuePicker/__tests__/getWordContrastsFromMarkup";
import {
  getWordsFromMarkup,
  listWordClashes,
} from "../../GroupedValuePicker/__tests__/listWordClashes";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { getPaintedContrast } from "../../PrivateCaseConversation/__tests__/getPaintedContrast";
import {
  getPaintedInkFromMarkup,
  isInside,
  isOverlapping,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  getQuarterFrames,
  makePresetStage,
} from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { ClassroomAccessRearrangement } from "../ClassroomAccessRearrangement";
import { inputSchema } from "../ClassroomAccessRearrangement.schema";
import {
  CLASSROOM_INPUTS,
  classroomStage,
  drawClassroom,
  getMarkedInk,
  getStraightMarkup,
  listDrawnTexts,
  listLearners,
  makeLongest,
} from "./classroomStage";
import type { Input } from "../ClassroomAccessRearrangement.schema";

const { default: usual, changed, crowded, dense, printOnly } = CLASSROOM_INPUTS;
const { getTheme, paintThemes } = classroomStage;
const BUILT_IN = ["classic", "avandar", "figtree-studio", "inter-studio"];
const STAGE = { left: 0, top: 0, right: 960, bottom: 600 };
/** The face of the board inside its line. */
const BOARD = { left: 340, top: 100, right: 690, bottom: 205 };
/** The way the learners take past the trace, in steps of three frames. */
const WALKING = Array.from({ length: 14 }, (_, index) => {
  return 82 + index * 3;
});

test("no word runs into a word, a line, a learner or the edge of the stage", () => {
  paintThemes.forEach((themeName) => {
    [usual, crowded, changed].forEach((input) => {
      [14, 41, 60, 69, 70, 96, 150].forEach((frame) => {
        const markup = getStraightMarkup(
          drawClassroom({ frame, input, themeName }),
        );
        assert.deepEqual(
          // The numbers pass the approach, which leaves them room. That has a
          // test of its own.
          listWordClashes({ markup }).filter((clash) => {
            return !/^"[1-6]" .* runs into a line/.test(clash);
          }),
          [],
          `${themeName} ${input.learners.length} f${frame}`,
        );
      });
    });
  });
});

test("the longest words of every field stay apart, whatever they are", () => {
  BUILT_IN.forEach((themeName) => {
    ["W", "@", "m"].forEach((letter) => {
      const input = makeLongest({ input: dense, letter });
      [14, 150].forEach((frame) => {
        const markup = drawClassroom({ frame, input, themeName });
        assert.deepEqual(
          listWordClashes({ markup: getStraightMarkup(markup) }),
          [],
          `${themeName} ${letter} f${frame}`,
        );
      });
    });
  });
});

test("everything painted is on the stage", () => {
  paintThemes.forEach((themeName) => {
    [usual, crowded].forEach((input) => {
      [14, 45, 58, 81, 90, 96, 150].forEach((frame) => {
        const markup = drawClassroom({ frame, input, themeName });
        getPaintedInkFromMarkup(markup).forEach((box) => {
          assert.ok(isInside(box, STAGE), `${themeName} f${frame}`);
        });
      });
    });
  });
});

test("every word can be read on what is painted under it", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    [usual, changed].forEach((input) => {
      [14, 41, 60, 70, 81, 96, 150].forEach((frame) => {
        const markup = getStraightMarkup(
          drawClassroom({ frame, input, themeName }),
        );
        // A label that is still fading in is not there to be read yet.
        const fading = listDrawnTexts({ frame, input, themeName })
          .filter(({ lines }) => {
            return (lines[0].opacity ?? 1) < 1;
          })
          .map(({ label }) => {
            return label;
          });
        assert.ok(frame === 60 || fading.length === 0, `f${frame} ${fading}`);
        assert.deepEqual(
          listFaintWords({ markup, ground }).filter(({ label }) => {
            return !fading.includes(label);
          }),
          [],
          `${themeName} f${frame}`,
        );
      });
    });
  });
});

test("the words of the crowded room are never stronger than the later ones", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    const read = ({ frame, text }: { frame: number; text: string }): number => {
      const drawn = listDrawnTexts({ frame, themeName }).find(({ label }) => {
        return label === text;
      });
      assert.ok(drawn, text);
      const { fill, opacity } = drawn.lines[0];
      return getPaintedContrast({
        fill: fill ?? "",
        opacity: opacity ?? 1,
        ground,
      });
    };
    const { before, after } = usual.phaseLabels;
    const early = read({ frame: 14, text: before });
    const late = read({ frame: 150, text: after });
    assert.ok(early <= late, `${themeName}: ${early} and ${late}`);
  });
});

/** The size a text is painted at, as far as its lines have grown. */
function _getSize({
  text,
  ...shot
}: Readonly<{
  text: string;
  frame: number;
  input: Input;
  themeName?: string;
}>): { size: number; numLines: number } {
  const drawn = listDrawnTexts(shot).find(({ label }) => {
    return label === text;
  });
  assert.ok(drawn, `no ${text} on f${shot.frame}`);
  const [{ top, bottom }] = drawn.lines;
  return { size: bottom - top, numLines: drawn.lines.length };
}

test("large print is half as large again and stays on the board", () => {
  BUILT_IN.forEach((themeName) => {
    ["Compare these shapes", "W".repeat(36), "@".repeat(36)].forEach((text) => {
      const input = {
        ...usual,
        activity: { ...usual.activity, boardText: text },
      };
      const [small, large] = [14, 150].map((frame) => {
        return _getSize({ text, frame, input, themeName });
      });
      const growth = large.size / small.size;
      assert.ok(growth >= 1.4, `${themeName} ${text}: ${growth.toFixed(2)}`);
      assert.ok(large.numLines <= 3, `${themeName}: ${large.numLines} lines`);
      getQuarterFrames({ from: 50, to: 71 }).forEach((frame) => {
        const drawn = listDrawnTexts({ frame, input, themeName }).find(
          ({ label }) => {
            return label === text;
          },
        );
        assert.ok(drawn && isInside(drawn, BOARD), `${themeName} f${frame}`);
      });
    });
  });
});

/** Classic with another size for the large print. */
const PRINT_STAGE = makePresetStage<Input>({
  presetId: "classroom-access-rearrangement",
  Preset: ClassroomAccessRearrangement,
  inputSchema,
  themes: [12, 20, 36, 40, 96].map((size) => {
    return {
      name: `print-${size}`,
      themeId: "classic",
      patches: [{ fontSizes: { "6xl": `${size}px` } }],
    };
  }),
});

test("large print is larger than before at every size a theme names", () => {
  PRINT_STAGE.themeNames
    .filter((themeName) => {
      return themeName.startsWith("print-");
    })
    .forEach((themeName) => {
      ["Compare these shapes", "Hi", "W".repeat(36)].forEach((text) => {
        const input = {
          ...usual,
          activity: { ...usual.activity, boardText: text },
        };
        const [small, large] = [14, 150].map((frame) => {
          const markup = PRINT_STAGE.draw({ frame, input, themeName });
          const drawn = getDrawnStockPaintFromMarkup(
            getStraightMarkup(markup),
          ).texts.find(({ label }) => {
            return label === text;
          });
          assert.ok(drawn, `no ${text} under ${themeName}`);
          return drawn;
        });
        assert.ok(isInside(large, BOARD), `${themeName}: ${text}`);
        const growth =
          (large.lines[0].bottom - large.lines[0].top) /
          (small.lines[0].bottom - small.lines[0].top);
        assert.ok(growth >= 1.4, `${themeName} ${text}: ${growth.toFixed(2)}`);
      });
    });
});

test("the desks are seen well in the way and step back behind the lane", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    const getStrongest = ({ name, frame }: { name: string; frame: number }) => {
      const ink = getPaintedInkFromMarkup(drawClassroom({ frame, themeName }));
      return Math.max(
        ...getMarkedInk({ ink, name }).map(({ color, opacity }) => {
          return getPaintedContrast({ fill: color, opacity, ground });
        }),
      );
    };
    const inTheWay = getStrongest({ name: "data-desks", frame: 14 });
    const parted = getStrongest({ name: "data-desk", frame: 150 });
    assert.ok(inTheWay >= 1.5, `${themeName}: ${inTheWay}`);
    assert.ok(parted <= inTheWay, `${themeName}: ${parted}`);
    const floor = {
      closed: getStrongest({ name: "data-common-activity", frame: 14 }),
      open: getStrongest({ name: "data-common-activity", frame: 150 }),
    };
    assert.ok(floor.closed < floor.open, themeName);
  });
});

test("a board without large print keeps its text and its line", () => {
  const read = ({ input, frame }: { input: Input; frame: number }) => {
    const markup = drawClassroom({ input, frame });
    return {
      text: _getSize({ text: input.activity.boardText, input, frame }),
      line: getMarkedInk({
        ink: getPaintedInkFromMarkup(markup),
        name: "data-board-adaptation",
      }),
    };
  };
  const { tableOnly } = CLASSROOM_INPUTS;
  [changed, tableOnly].forEach((input) => {
    const early = read({ input, frame: 14 });
    [62, 70, 150].forEach((frame) => {
      assert.deepEqual(read({ input, frame }), early, `f${frame}`);
    });
  });
  assert.notDeepEqual(
    read({ input: printOnly, frame: 150 }).line,
    read({ input: printOnly, frame: 14 }).line,
  );
  // Before its change, a board looks like one that is not going to change.
  assert.deepEqual(
    read({ input: printOnly, frame: 14 }).line.map(({ color, opacity }) => {
      return { color, opacity };
    }),
    read({ input: tableOnly, frame: 14 }).line.map(({ color, opacity }) => {
      return { color, opacity };
    }),
  );
});

test("a table that is not shared keeps its place and its angle", () => {
  const read = ({ input, frame }: { input: Input; frame: number }) => {
    return drawClassroom({ input, frame }).match(
      /data-shared-table="[^"]*" transform="([^"]*)"/,
    )?.[1];
  };
  [14, 60, 150].forEach((frame) => {
    [changed, printOnly].forEach((input) => {
      assert.equal(read({ input, frame }), "translate(380 370) rotate(-12)");
    });
  });
  assert.equal(
    read({ input: usual, frame: 14 }),
    "translate(380 370) rotate(-12)",
  );
  assert.equal(
    read({ input: usual, frame: 150 }),
    "translate(380 370) rotate(0)",
  );
});

test("the approach leaves room around every number that passes it", () => {
  [usual, crowded, CLASSROOM_INPUTS.wheeledLastOfSix].forEach((input) => {
    ["classic", "inter-studio", "wildest-lines"].forEach((themeName) => {
      const frames =
        themeName === "classic"
          ? getQuarterFrames({ from: 81, to: 121 })
          : WALKING;
      frames.forEach((frame) => {
        const markup = drawClassroom({ frame, input, themeName });
        const trace = getMarkedInk({
          ink: getPaintedInkFromMarkup(markup),
          name: "data-approach-trace",
        });
        assert.ok(trace.length > 0);
        const holes = [
          ...markup.matchAll(
            /data-number-room="\d" x="([-\d.e]+)" y="([-\d.e]+)" width="([-\d.e]+)" height="([-\d.e]+)"/g,
          ),
        ].map(([, x, y, width, height]) => {
          return {
            left: Number(x),
            top: Number(y),
            right: Number(x) + Number(width),
            bottom: Number(y) + Number(height),
          };
        });
        listLearners(markup).forEach(({ number }) => {
          const isStruck = trace.some((piece) => {
            return isOverlapping(piece, number);
          });
          const hasRoom = holes.some((hole) => {
            return isInside(number, hole);
          });
          assert.ok(!isStruck || hasRoom, `${themeName} f${frame}`);
        });
      });
    });
  });
});

test("each learner carries their number of the roster, close to the head", () => {
  paintThemes.forEach((themeName) => {
    [14, 96, 150].forEach((frame) => {
      const markup = drawClassroom({ frame, input: crowded, themeName });
      listLearners(markup).forEach(({ at, number }, index) => {
        assert.equal(number.label, String(index + 1));
        const distance = Math.hypot(
          (number.left + number.right) / 2 - at.x,
          (number.top + number.bottom) / 2 - (at.y - 12),
        );
        assert.ok(distance <= 26, `${themeName} f${frame}: ${distance}`);
      });
      const numbers = getWordsFromMarkup(getStraightMarkup(markup)).filter(
        ({ label }) => {
          return label === "1";
        },
      );
      assert.equal(numbers.length, 2, "one on the learner, one in the roster");
    });
  });
});
