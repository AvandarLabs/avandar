/** The records are compared first. Then the authored outcome shows at once. */
import assert from "node:assert/strict";
import test from "node:test";
import {
  createGraphicTextPatch,
  getSourceWithThemePatch,
} from "../../../textFit/__tests__/ownBoxStockTextFitTestHelpers";
import { getRenderedTextFitReport } from "../../../textFit/getRenderedTextFitReport/getRenderedTextFitReport";
import { mountInDom } from "../../DecisionFork/__tests__/mountInDom";
import {
  getDistance,
  getUnion,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  ACCENT,
  draw,
  getTheme,
  INPUT_NAMES,
  INPUTS,
  makeElement,
  readFrame,
  themeNames,
  type Card,
  type InputName,
} from "./duplicateStage";

const STACKS: readonly InputName[] = ["default", "dense", "stacks of three"];
const PAIRS: readonly InputName[] = [
  "changed",
  "pairs of three",
  "pairs with an open group",
];

/** Some markup without the names tests and readers find things by. */
function _getPaint(markup: string): string {
  return markup.replace(/ data-[\w-]+="[^"]*"/g, "");
}

/** Where the exact value of a card is written, from the card's corner. */
function _getValuePlace({ box, texts }: Readonly<Card>): number[] {
  const [value] = texts.filter(({ y }) => {
    return y - box.top > 60 && y - box.top < 90;
  });
  return [value.x - box.left, value.y - box.top];
}

function _getComparisonInk(options: Parameters<typeof readFrame>[0]) {
  return readFrame(options).ink.filter(({ data }) => {
    return "data-comparison-ruler" in data;
  });
}

test("nothing tells the retained record apart before f71", () => {
  INPUT_NAMES.forEach((name) => {
    const input = INPUTS[name];
    const isOpen = {
      ...input,
      groups: input.groups.map((group) => {
        return { ...group, retainedId: null };
      }),
    };
    [0, 11.75, 12, 20, 28, 42, 55.25, 69, 70, 70.75].forEach((frame) => {
      assert.equal(
        _getPaint(draw({ frame, input })),
        _getPaint(draw({ frame, input: isOpen })),
        `${name} f${frame}`,
      );
    });
    assert.deepEqual(readFrame({ name, frame: 11.75 }).ink, [], name);
    assert.ok(readFrame({ name, frame: 12 }).cards.length > 0, name);
  });
});

test("every value stands in one row of its card, in line from f42", () => {
  INPUT_NAMES.filter((name) => {
    return name !== "minimum";
  }).forEach((name) => {
    [42, 55, 70].forEach((frame) => {
      const { cards } = readFrame({ name, frame });
      INPUTS[name].groups.forEach(({ id }) => {
        const own = cards.filter(({ group }) => {
          return group === id;
        });
        own.forEach((card) => {
          assert.equal(card.box.left, own[0].box.left, `${name} f${frame}`);
          assert.deepEqual(_getValuePlace(card), _getValuePlace(own[0]));
        });
      });
    });
  });
});

test("a bracket joins the first and the last value of a group, f43 to f70", () => {
  INPUT_NAMES.forEach((name) => {
    assert.deepEqual(_getComparisonInk({ name, frame: 42.75 }), [], name);
    assert.ok(_getComparisonInk({ name, frame: 43 }).length > 0, name);
    const { cards } = readFrame({ name, frame: 69 });
    const ink = _getComparisonInk({ name, frame: 69 });
    INPUTS[name].groups.forEach(({ id }) => {
      const bracket = getUnion(
        ink.filter(({ data }) => {
          return data["data-comparison-ruler"] === id;
        }),
      )!;
      const own = cards.filter(({ group }) => {
        return group === id;
      });
      const first = own[0].box;
      const last = own[own.length - 1].box;
      // A value's letters reach from about 67 to 78 under its card's top.
      assert.ok(bracket.top >= first.top + 56, `${name}: ${bracket.top}`);
      assert.ok(bracket.top <= first.top + 78, name);
      assert.ok(bracket.bottom >= last.top + 67, name);
      assert.ok(bracket.bottom <= last.top + 92, name);
      assert.ok(bracket.left >= first.left - 16, name);
      assert.ok(bracket.right <= first.right, name);
    });
    getQuarterFrames({ from: 106, to: 110 }).forEach((frame) => {
      assert.deepEqual(_getComparisonInk({ name, frame }), [], name);
    });
  });
});

const DECIDING_FRAMES = [70.75, 71, 71.25, 106, 150];

test("border and paint order show the outcome together on f71", () => {
  INPUT_NAMES.forEach((name) => {
    DECIDING_FRAMES.forEach((frame) => {
      const { cards } = readFrame({ name, frame });
      const place = `${name} f${frame}`;
      INPUTS[name].groups.forEach(({ id, retainedId, records }) => {
        const own = cards.filter(({ group }) => {
          return group === id;
        });
        const accented = own.flatMap((card) => {
          return card.isAccented ? [card.id] : [];
        });
        const shown = frame >= 71 ? retainedId : null;
        assert.deepEqual(accented, shown === null ? [] : [shown], place);
        const lastId = records[records.length - 1].id;
        assert.equal(own[own.length - 1].id, shown ?? lastId, place);
      });
    });
  });
});

test("the roles show with the outcome on f71", () => {
  INPUT_NAMES.filter((name) => {
    // Every label of this one reads the same.
    return name !== "dense";
  }).forEach((name) => {
    const { groups, labels, finalView } = INPUTS[name];
    const resolved = groups.filter(({ retainedId }) => {
      return retainedId !== null;
    });
    const alternatives = resolved.flatMap(({ records }) => {
      return finalView === "comparison-pair" ? records.slice(1) : [];
    });
    DECIDING_FRAMES.forEach((frame) => {
      const { texts } = readFrame({ name, frame });
      const count = (label: string) => {
        return texts.filter((text) => {
          return text.label === label;
        }).length;
      };
      const isShown = frame >= 71 ? 1 : 0;
      const place = `${name} f${frame}`;
      const numOpen = groups.length - resolved.length;
      assert.equal(count(labels.retained), isShown * resolved.length, place);
      assert.equal(count(labels.unresolved), isShown * numOpen, place);
      if (finalView === "comparison-pair") {
        const numRoles = isShown * alternatives.length;
        assert.equal(count(labels.alternatives), numRoles, place);
      }
    });
  });
});

test("alternatives close in from f71 to f105 and get their name on f106", () => {
  STACKS.filter((name) => {
    return name !== "dense";
  }).forEach((name) => {
    const { groups, labels } = INPUTS[name];
    const getCaptions = (frame: number) => {
      return readFrame({ name, frame }).texts.filter(({ label }) => {
        return label === labels.alternatives;
      });
    };
    const resolved = groups.filter(({ retainedId }) => {
      return retainedId !== null;
    });
    assert.deepEqual(getCaptions(105.75), [], name);
    assert.equal(getCaptions(106).length, resolved.length, name);
    const getBoxes = (frame: number) => {
      return readFrame({ name, frame }).cards.map(({ id, box }) => {
        return `${id} ${Object.values(box).join(" ")}`;
      });
    };
    assert.deepEqual(getBoxes(105), getBoxes(150));
    assert.notDeepEqual(getBoxes(103), getBoxes(150));
  });
});

test("the alternatives' name is joined to the first edge in sight", () => {
  STACKS.forEach((name) => {
    const { cards, ink, texts } = readFrame({ name, frame: 114 });
    INPUTS[name].groups.forEach(({ id, retainedId, records }) => {
      const own = cards.filter(({ group }) => {
        return group === id;
      });
      const joint = ink.filter(({ data }) => {
        return data["data-alternatives-of"] === id;
      });
      if (retainedId === null) {
        assert.deepEqual(joint, []);
        return;
      }
      const front = own[own.length - 1].box;
      const first = own[own.length - 2];
      assert.equal(
        first.id,
        records.find((record) => {
          return record.id !== retainedId;
        })!.id,
      );
      // The edge in sight is under the retained card.
      const edge = { ...first.box, top: front.bottom };
      const mark = getUnion(joint)!;
      assert.equal(getDistance(mark, edge), 0, name);
      assert.ok(mark.top > front.bottom, name);
      // It ends at this very edge, over the edge of the next alternative.
      assert.ok(Math.abs(mark.right - first.box.left) <= 1, name);
      assert.ok(mark.top < first.box.bottom - 2, name);
      const stackBottom = Math.max(
        ...own.map(({ box }) => {
          return box.bottom;
        }),
      );
      const caption = texts.find(({ label, top, left }) => {
        return (
          label === INPUTS[name].labels.alternatives &&
          top > stackBottom - 6 &&
          Math.abs(left - front.left) < 8
        );
      })!;
      assert.ok(caption, name);
      assert.ok(caption.y - 0.73 * caption.fontSize > stackBottom, name);
      assert.ok(getDistance(mark, caption) <= 4, name);
      assert.ok(caption.top - stackBottom <= 8, name);
    });
  });
});

test("an open group keeps equal, separate cards", () => {
  (["default", "dense"] as const).forEach((name) => {
    const getOpen = (frame: number) => {
      return readFrame({ name, frame }).cards.filter(({ group }) => {
        return group === INPUTS[name].groups[1].id;
      });
    };
    const before = getOpen(42);
    getQuarterFrames({ from: 70, to: 112 }).forEach((frame) => {
      const boxes = getOpen(frame).map(({ box, isAccented, holes }) => {
        return { box, isAccented, holes };
      });
      assert.deepEqual(
        boxes,
        before.map(({ box }) => {
          return { box, isAccented: false, holes: [] };
        }),
        `${name} f${frame}`,
      );
    });
  });
});

test("side by side no card covers another and every value is whole", () => {
  PAIRS.forEach((name) => {
    const { groups, showRecordIds } = INPUTS[name];
    [106, 150].forEach((frame) => {
      const { cards, texts } = readFrame({ name, frame });
      cards.forEach((card, index) => {
        assert.deepEqual(card.holes, [], name);
        cards.slice(index + 1).forEach((other) => {
          assert.ok(getDistance(card.box, other.box) >= 4, name);
        });
        const words = card.texts.map(({ label }) => {
          return label;
        });
        const { records } = groups.find(({ id }) => {
          return id === card.group;
        })!;
        const record = records.find(({ id }) => {
          return id === card.id;
        })!;
        assert.ok(words.includes(record.comparisonValue), name);
        assert.ok(words.includes(record.label), name);
        assert.equal(words.includes(record.id), showRecordIds, name);
      });
      texts.forEach(({ pieces }) => {
        assert.equal(pieces.length, 1, name);
      });
    });
  });
});

themeNames.forEach((themeName) => {
  test(`everything is settled before the loop fade under ${themeName}`, () => {
    const { graphic } = getTheme(themeName).semantic.motion.loopFade;
    (["default", "changed"] as const).forEach((name) => {
      const rest = 180 - graphic - 12;
      const { markup, texts } = readFrame({ name, frame: rest, themeName });
      assert.ok(texts.length > 0);
      [rest + 0.25, 150, 180 - graphic, 179].forEach((frame) => {
        assert.equal(readFrame({ name, frame, themeName }).markup, markup);
      });
    });
  });
});

test("the longest words stay in the picture at the widest tracking", () => {
  const themeName = "widest-tracking-classic";
  [66, 114, 150].forEach((frame) => {
    const { texts } = readFrame({ name: "dense", frame, themeName });
    assert.ok(texts.length > 0);
    texts.forEach(({ label, left, right }) => {
      assert.ok(left >= 0 && right <= 960, `f${frame} ${label}: ${right}`);
    });
  });
});

test("the words of the outcome are measured before it", () => {
  (["default", "changed"] as const).forEach((name) => {
    const measure = (frame: number) => {
      return Object.keys(
        getRenderedTextFitReport({
          request: {
            preset: "duplicate-review-stack",
            schemaVersion: 1,
            input: INPUTS[name],
          },
          outerSource: getSourceWithThemePatch(
            "figtree-studio",
            createGraphicTextPatch({ data: { size: "14px" } }),
          ),
          frames: [frame],
        }).layouts,
      ).sort();
    };
    assert.deepEqual(measure(20), measure(150));
  });
});

test("seeking in one mounted tree draws what a fresh tree draws", async (context) => {
  const tree = mountInDom(context);
  const frames = [0, 23, 60, 72, 86, 99, 150, 110, 80, 64, 39, 12, 165, 30];
  await (["stacks of three", "pairs of three"] as const).reduce(
    async (earlier, name) => {
      await earlier;
      await frames.reduce(async (previous, frame) => {
        await previous;
        const element = makeElement({ frame, input: INPUTS[name] });
        assert.equal(await tree.draw(element), await tree.drawFresh(element));
      }, Promise.resolve());
    },
    Promise.resolve(),
  );
});
