import assert from "node:assert/strict";
import test from "node:test";
import { mountInDom } from "../../OfflineLedger/__tests__/mountInDom";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  EVIDENCE_INPUT_NAMES,
  EVIDENCE_INPUTS,
  evidenceStage,
  FEW_THEMES,
  getPaintedValues,
  type PaintedValue,
} from "./evidenceStage";
import type { Input } from "../LateTypeEvidence.schema";

const { draw, makeElement, timingThemes } = evidenceStage;

/** From the readable word on: closely while copies move, else in steps. */
const WATCHED_FRAMES = [
  57,
  61,
  65,
  69,
  73,
  77,
  81,
  82,
  85,
  89,
  93,
  97,
  ...getQuarterFrames({ from: 99, to: 129 }),
  133,
  141,
  149,
  157,
  165,
  167,
];

function _getFlag(markup: string): string {
  return markup.match(/data-import-completed="([^"]*)"/)![1];
}

type Shot = { frame: number; values: PaintedValue[]; flag: string };

const SHOTS = new Map<string, Shot[]>();

/** The moving part of the clip in quarter frames, drawn once for all tests. */
function _getShots({
  name,
  themeName,
}: Readonly<{
  name: keyof typeof EVIDENCE_INPUTS;
  themeName: string;
}>): Shot[] {
  const key = `${name} ${themeName}`;
  const shots =
    SHOTS.get(key) ??
    getQuarterFrames({ from: 99, to: 129 }).map((frame) => {
      const markup = draw({ input: EVIDENCE_INPUTS[name], frame, themeName });
      return {
        frame,
        values: getPaintedValues(markup),
        flag: _getFlag(markup),
      };
    });
  SHOTS.set(key, shots);
  return shots;
}

test("copies go row by row at the height of their row", () => {
  timingThemes.forEach((themeName) => {
    EVIDENCE_INPUT_NAMES.forEach((name) => {
      const input: Input = EVIDENCE_INPUTS[name];
      const where = `${themeName} ${name}`;
      const rows = getPaintedValues(draw({ input, frame: 100, themeName }));
      const shots = _getShots({ name, themeName })
        .filter(({ frame }) => {
          return frame >= 101;
        })
        .map(({ values }) => {
          return values.filter(({ isCopy }) => {
            return isCopy;
          });
        });
      const starts = input.values.map((value) => {
        return shots.findIndex((copies) => {
          return copies.some((copy) => {
            return copy.value === value;
          });
        });
      });
      assert.equal(starts[0], 0, `${where} starts on f101`);
      starts.slice(1).forEach((start, index) => {
        assert.ok(start > starts[index], `${where} row ${index + 1}`);
      });
      input.values.forEach((value, index) => {
        const way = shots.flatMap((copies) => {
          return copies.filter((copy) => {
            return copy.value === value;
          });
        });
        way.forEach(({ x, y }, step) => {
          assert.ok(Math.abs(y - rows[index].y) <= 1, `${where} ${value}`);
          assert.ok(step === 0 || x >= way[step - 1].x - 1e-9, where);
        });
        const last = way[way.length - 1];
        assert.equal(last.x, 564, `${where} ${value} lands`);
        assert.ok(last.opacity >= 0.99, `${where} ${value}`);
      });
    });
  });
});

test("shown originals never leave, dim or move", () => {
  timingThemes.forEach((themeName) => {
    (["default", "holdShown", "dense", "exactForms"] as const).forEach(
      (name) => {
        const input: Input = EVIDENCE_INPUTS[name];
        const getSources = (frame: number) => {
          return getPaintedValues(draw({ input, frame, themeName })).filter(
            ({ isCopy }) => {
              return !isCopy;
            },
          );
        };
        const first = getSources(57);
        assert.equal(first.length, input.values.length, `${themeName} ${name}`);
        WATCHED_FRAMES.forEach((frame) => {
          assert.deepEqual(
            getSources(frame),
            first,
            `${themeName} ${name} f${frame}`,
          );
        });
      },
    );
  });
});

test("a hidden original goes only once its copy can be read", () => {
  timingThemes.forEach((themeName) => {
    (
      ["changed", "widenHidden", "denseHold", "exactFormsHidden"] as const
    ).forEach((name) => {
      const input: Input = EVIDENCE_INPUTS[name];
      WATCHED_FRAMES.forEach((frame) => {
        const painted = getPaintedValues(draw({ input, frame, themeName }));
        input.values.forEach((value, index) => {
          const where = `${themeName} ${name} f${frame} row ${index}`;
          const own = painted.filter((item) => {
            return item.value === value;
          });
          const source = own.find(({ isCopy }) => {
            return !isCopy;
          });
          const copy = own.find(({ isCopy }) => {
            return isCopy;
          });
          const isReadable = (item: typeof copy) => {
            return item !== undefined && item.opacity >= 0.9;
          };
          assert.ok(isReadable(source) || isReadable(copy), where);
          if (source?.opacity !== 1) {
            assert.ok(isReadable(copy) && copy!.x === 564, where);
          }
          if (frame >= 128) {
            assert.equal(source, undefined, where);
          }
        });
      });
    });
  });
});

test("widening is complete on the last landing and a hold never is", () => {
  timingThemes.forEach((themeName) => {
    EVIDENCE_INPUT_NAMES.forEach((name) => {
      const input: Input = EVIDENCE_INPUTS[name];
      const others = [0, 48, 82, 95, 150, 167, 179].map((frame) => {
        const markup = draw({ input, frame, themeName });
        return {
          frame,
          values: getPaintedValues(markup),
          flag: _getFlag(markup),
        };
      });
      [..._getShots({ name, themeName }), ...others].forEach(
        ({ frame, values, flag }) => {
          const landed = values.filter(({ isCopy, x }) => {
            return isCopy && x === 564;
          });
          const isWhole = landed.length === input.values.length;
          assert.equal(
            flag,
            String(input.policy === "widen-to-text" && isWhole),
            `${themeName} ${name} f${frame}`,
          );
        },
      );
    });
  });
});

test("a held import keeps its open panel and marks every copy as waiting", () => {
  timingThemes.forEach((themeName) => {
    EVIDENCE_INPUT_NAMES.forEach((name) => {
      const input: Input = EVIDENCE_INPUTS[name];
      const isHeld = input.policy === "hold-for-review";
      const count = ({
        frame,
        mark,
      }: Readonly<{ frame: number; mark: string }>) => {
        const markup = draw({ input, frame, themeName });
        const tags = [
          ...markup.matchAll(new RegExp(`<[^>]* ${mark}(=| )[^>]*>`, "g")),
        ];
        tags.forEach(([tag]) => {
          assert.match(tag, /stroke-dasharray="/, `${themeName} ${mark}`);
        });
        return tags.length;
      };
      const where = `${themeName} ${name}`;
      assert.equal(count({ frame: 81.75, mark: "data-waiting-panel" }), 0);
      [82, 100, 112, 128, 165].forEach((frame) => {
        assert.equal(
          count({ frame, mark: "data-waiting-panel" }),
          isHeld ? 1 : 0,
          `${where} f${frame}`,
        );
      });
      [128, 165].forEach((frame) => {
        assert.equal(
          count({ frame, mark: "data-waiting-copy" }),
          isHeld ? input.values.length : 0,
          `${where} f${frame}`,
        );
      });
    });
  });
});

test("every value keeps each of its characters", () => {
  EVIDENCE_INPUT_NAMES.forEach((name) => {
    const input: Input = EVIDENCE_INPUTS[name];
    const markup = draw({ input, frame: 150 });
    const copies = getPaintedValues(markup).filter(({ isCopy }) => {
      return isCopy;
    });
    assert.deepEqual(
      copies.map(({ value }) => {
        return value;
      }),
      input.values,
      name,
    );
    const painted = [
      ...markup.matchAll(
        /<text[^>]*data-literal-value="[^"]*"[^>]*>(.*?)<\/text>/g,
      ),
    ].map(([, content]) => {
      return content.replace(/<[^>]*>/g, "").replace(/·/g, " ");
    });
    assert.deepEqual(new Set(painted), new Set(input.values), name);
  });
});

test("everything rests from f128 to the loop fade", () => {
  timingThemes.forEach((themeName) => {
    EVIDENCE_INPUT_NAMES.forEach((name) => {
      const input = EVIDENCE_INPUTS[name];
      const settled = draw({ input, frame: 128, themeName });
      [150, 167].forEach((frame) => {
        assert.equal(
          draw({ input, frame, themeName }),
          settled,
          `${themeName} ${name} f${frame}`,
        );
      });
    });
  });
});

test("the cues hold in the themes with the wildest motion", () => {
  FEW_THEMES.forEach((themeName) => {
    const input = EVIDENCE_INPUTS.default;
    const getNumCopies = (frame: number) => {
      return getPaintedValues(draw({ input, frame, themeName })).filter(
        ({ isCopy }) => {
          return isCopy;
        },
      ).length;
    };
    assert.equal(getNumCopies(100.75), 0, themeName);
    assert.equal(getNumCopies(101), 1, themeName);
    assert.equal(getNumCopies(127), 4, themeName);
  });
});

test("seeking one mounted tree draws what a new tree draws", async (context) => {
  const tree = mountInDom(context);
  const order = [150, 42, 77, 12, 91, 118, 101, 53, 179, 0, 125, 112.25];
  await order.reduce<Promise<void>>(async (previous, frame) => {
    await previous;
    const element = makeElement({ frame, input: EVIDENCE_INPUTS.changed });
    assert.equal(await tree.draw(element), await tree.drawFresh(element));
  }, Promise.resolve());
});
