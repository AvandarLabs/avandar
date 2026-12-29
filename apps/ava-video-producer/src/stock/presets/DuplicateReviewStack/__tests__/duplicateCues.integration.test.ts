/** The records are compared first. Then the authored outcome shows at once. */
import assert from "node:assert/strict";
import test from "node:test";
import { mountInDom } from "../../../../../tests/helpers/mountInDom/mountInDom";
import {
  createGraphicTextPatch,
  getSourceWithThemePatch,
} from "../../../textFit/__tests__/ownBoxStockTextFitTestHelpers";
import { getRenderedTextFitReport } from "../../../textFit/getRenderedTextFitReport/getRenderedTextFitReport";
import {
  getDistance,
  getUnion,
  type Box,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  ACCENT,
  draw,
  getTheme,
  INPUT_NAMES,
  INPUTS,
  makeElement,
  PAIRS,
  readFrame,
  readPlaces,
  STACKS,
  themeNames,
  type Card,
} from "./duplicateStage";

/** Some markup without what paints nothing: names to find by, empty groups. */
function _getPaint(markup: string): string {
  return markup.replace(/ data-[\w-]+="[^"]*"/g, "").replaceAll("<g></g>", "");
}

/** Where the exact value of a card is written, from the card's corner. */
function _getValuePlace({ box, texts }: Readonly<Card>): number[] {
  const [value] = texts.filter(({ y }) => {
    return y - box.top > 60 && y - box.top < 90;
  });
  return [value.x - box.left, value.y - box.top];
}

/** The lit row of one value: as wide as a card, and one line high. */
function _isBand({ left, top, right, bottom }: Box): boolean {
  return right - left > 250 && Math.abs(bottom - top - 21) < 1;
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

test("every value stands in one row of its card, in one column of a stack", () => {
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
          const isInLine = card.box.left === own[0].box.left;
          assert.equal(isInLine, STACKS.includes(name) || card === own[0]);
          assert.deepEqual(_getValuePlace(card), _getValuePlace(own[0]));
        });
      });
    });
  });
});

test("a line joins the first and the last value of a group, f43 to f70", () => {
  INPUT_NAMES.forEach((name) => {
    assert.deepEqual(_getComparisonInk({ name, frame: 42.75 }), [], name);
    assert.ok(_getComparisonInk({ name, frame: 43 }).length > 0, name);
    const { cards } = readFrame({ name, frame: 69 });
    const ink = _getComparisonInk({ name, frame: 69 });
    INPUTS[name].groups.forEach(({ id }) => {
      const bracket = getUnion(
        ink.filter((mark) => {
          return mark.data["data-comparison-ruler"] === id && !_isBand(mark);
        }),
      )!;
      const own = cards.filter(({ group }) => {
        return group === id;
      });
      const first = own[0].box;
      const last = own[own.length - 1].box;
      // A value's letters reach from about 67 to 78 under its card's top.
      const top = Math.min(first.top, last.top);
      assert.ok(bracket.top >= top + 56, `${name}: ${bracket.top}`);
      // The first card of a column is its highest one, of a pair the lowest.
      const isPair = PAIRS.includes(name);
      const [high, low] = isPair ? [last, first] : [first, last];
      const lowest = high.top + (isPair ? 86 : 78);
      assert.ok(bracket.top <= lowest, `${name}: ${bracket.top}`);
      assert.ok(bracket.bottom >= low.top + 67, name);
      assert.ok(bracket.bottom <= low.top + 92, name);
      assert.ok(bracket.left >= first.left - 16, name);
      assert.ok(bracket.right <= last.right, name);
      // In a row it ends with the last value, in a column it stays beside them.
      const end = PAIRS.includes(name) ? last.right - 2 : first.left - 1;
      assert.ok(bracket.right >= end, `${name}: ${bracket.right}`);
    });
    getQuarterFrames({ from: 106, to: 110 }).forEach((frame) => {
      assert.deepEqual(_getComparisonInk({ name, frame }), [], name);
    });
  });
});

test("the line of a pair runs under every value, whatever height it is at", () => {
  PAIRS.forEach((name) => {
    [69, 74].forEach((frame) => {
      const { markup } = readFrame({ name, frame });
      const cards = readPlaces({ name, frame });
      INPUTS[name].groups.forEach(({ id, records }) => {
        const [, line] = markup.match(
          new RegExp(`<g data-comparison-ruler="${id}"[^>]*><path d="([^"]*)"`),
        )!;
        const heights = [...line.matchAll(/V([-\d.e]+)/g)].map(([, y]) => {
          return Number(y);
        });
        assert.equal(heights.length, records.length, name);
        records.forEach((record, index) => {
          const distance = heights[index] - cards.get(record.id)!.top;
          // Under a value's letters and over the record's ID.
          assert.ok(distance > 80 && distance < 90, `${name}: ${distance}`);
        });
      });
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

test("a group's status shows with the outcome on f71", () => {
  INPUT_NAMES.filter((name) => {
    // Every label of the dense ones reads the same.
    return !name.startsWith("dense");
  }).forEach((name) => {
    const { groups, labels, finalView } = INPUTS[name];
    const numOpen = groups.filter(({ retainedId }) => {
      return retainedId === null;
    }).length;
    DECIDING_FRAMES.forEach((frame) => {
      const { texts } = readFrame({ name, frame });
      const count = (label: string) => {
        return texts.filter(({ label: own, pieces }) => {
          return own === label && pieces.length === 1;
        }).length;
      };
      const isShown = frame >= 71 ? 1 : 0;
      const place = `${name} f${frame}`;
      const numRetained = isShown * (groups.length - numOpen);
      assert.equal(count(labels.retained), numRetained, place);
      assert.equal(count(labels.unresolved), isShown * numOpen, place);
      if (finalView === "comparison-pair") {
        assert.equal(count(labels.alternatives), numRetained && _count(name));
      }
    });
  });
});

/** How many alternatives the resolved groups of an input have. */
function _count(name: (typeof INPUT_NAMES)[number]): number {
  return INPUTS[name].groups.reduce((sum, { records, retainedId }) => {
    return retainedId === null ? sum : sum + records.length - 1;
  }, 0);
}

test("alternatives close in from f71 to f105 and get their name on f106", () => {
  STACKS.filter((name) => {
    return !name.startsWith("dense");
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

test("in the pair view no card ever covers another and every value is whole", () => {
  PAIRS.forEach((name) => {
    const { groups, showRecordIds } = INPUTS[name];
    getQuarterFrames({ from: 24, to: 106 }).forEach((frame) => {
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
