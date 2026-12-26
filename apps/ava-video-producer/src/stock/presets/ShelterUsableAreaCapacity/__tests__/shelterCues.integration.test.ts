import assert from "node:assert/strict";
import test from "node:test";
import { getDistance } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  getInkOf,
  getTexts,
  getTiles,
  SHELTER_INPUT_NAMES,
  SHELTER_INPUTS,
  shelterStage,
  type Word,
} from "./shelterStage";
import type { Input } from "../ShelterUsableAreaCapacity.schema";

const { draw, timingThemes } = shelterStage;
const { copy } = SHELTER_INPUTS.default;
/** From here on a text counts as readable. */
const READABLE = 0.9;

/** The figure that stands closest to some words. */
function _getFigureOf({
  texts,
  label,
}: Readonly<{ texts: readonly Word[]; label: string }>): Word | undefined {
  const words = texts.find((text) => {
    return text.label === label;
  });
  const figures = texts.filter((text) => {
    return /^[\d.]+$/.test(text.label);
  });
  return (
    words &&
    [...figures].sort((first, second) => {
      return getDistance(first, words) - getDistance(second, words);
    })[0]
  );
}

type Told = Readonly<{
  frame: number;
  label: string;
  figure: string;
  input?: Input;
  themeName?: string;
}>;

function _assertTold({ label, figure, ...shot }: Told): void {
  const where = `${shot.themeName ?? "classic"} f${shot.frame} ${label}`;
  const texts = getTexts(draw(shot));
  const words = texts.find((text) => {
    return text.label === label;
  });
  const own = _getFigureOf({ texts, label });
  assert.ok(words, where);
  assert.equal(own?.label, figure, where);
  assert.ok(words.opacity >= READABLE, `${where} words ${words.opacity}`);
  assert.ok(own!.opacity >= READABLE, `${where} figure ${own!.opacity}`);
}

function _countLabel({
  label,
  ...shot
}: Readonly<{
  frame: number;
  label: string;
  input?: Input;
  themeName?: string;
}>): number {
  return getTexts(draw(shot)).filter((text) => {
    return text.label === label;
  }).length;
}

test("f14 tells the gross area and no usable area, places or people", () => {
  const texts = getTexts(draw({ frame: 14 })).map(({ label }) => {
    return label;
  });
  assert.ok(texts.includes("24"));
  assert.ok(texts.includes(copy.context));
  ["12", "6", "8", "0", copy.usable, copy.benchmark, copy.capacity].forEach(
    (label) => {
      assert.ok(!texts.includes(label), label);
    },
  );
  // The figure 2 is only the key of the second role: on its tile and its row.
  assert.equal(
    texts.filter((label) => {
      return label === "2";
    }).length,
    2,
  );
});

/** Each figure with its words: its first frame and when it must be read. */
const FIGURES = [
  { label: copy.usable, figure: "12", cue: 69, readable: 69 },
  { label: copy.benchmark, figure: "2", cue: 70, readable: 82 },
  { label: copy.capacity, figure: "6", cue: 91, readable: 103 },
  { label: copy.demand, figure: "8", cue: 104, readable: 123 },
  { label: copy.shortfall, figure: "2", cue: 124, readable: 124 },
  { label: copy.spare, figure: "0", cue: 124, readable: 124 },
];

FIGURES.forEach(({ label, figure, cue, readable }) => {
  test(`"${label}" is not there before f${cue} and can be read on f${readable}`, () => {
    timingThemes.forEach((themeName) => {
      [cue - 12, cue - 1, cue - 0.25].forEach((frame) => {
        assert.equal(
          _countLabel({ frame, label, themeName }),
          0,
          `${themeName} f${frame}`,
        );
      });
      [readable, 138, 150].forEach((frame) => {
        _assertTold({ frame, label, figure, themeName });
      });
      assert.equal(_countLabel({ frame: cue + 1, label, themeName }), 1);
    });
  });
});

test("the areas of the roles are told on f69 and add up to the gross area", () => {
  const areas: Array<[string, string]> = [
    [copy.sleeping, "12"],
    [copy.circulation, "4"],
    [copy.storage, "4"],
    [copy.closed, "4"],
  ];
  timingThemes.forEach((themeName) => {
    const [before, told] = [68.75, 69].map((frame) => {
      return ["12", "4"].map((label) => {
        return _countLabel({ frame, label, themeName });
      });
    });
    // The key of the fourth role is a 4 too: on its tile and in its row.
    assert.deepEqual(before, [0, 2]);
    assert.deepEqual(told, [2, 5]);
  });
  const texts = getTexts(draw({ frame: 69 }));
  areas.forEach(([label, area]) => {
    const words = texts.find((text) => {
      return text.label === label;
    })!;
    const inRow = texts.filter((text) => {
      const middle = (text.top + text.bottom) / 2;
      return (
        /^\d+$/.test(text.label) &&
        text.left > 440 &&
        middle > words.top &&
        middle < words.bottom
      );
    });
    assert.ok(
      inRow.some((text) => {
        return text.label === area && text.opacity >= READABLE;
      }),
      label,
    );
  });
});

test("the unit stands with the usable area on f69", () => {
  const texts = getTexts(draw({ frame: 69 }));
  const usable = _getFigureOf({ texts, label: copy.usable })!;
  assert.ok(
    texts.some((text) => {
      return text.label === copy.areaUnit && getDistance(text, usable) < 20;
    }),
  );
});

test("without a usable area all four results are still told", () => {
  const input = SHELTER_INPUTS.zeroUsable;
  [
    { label: copy.usable, figure: "0" },
    { label: copy.capacity, figure: "0" },
    { label: copy.demand, figure: "8" },
    { label: copy.shortfall, figure: "8" },
    { label: copy.spare, figure: "0" },
  ].forEach((told) => {
    _assertTold({ ...told, input, frame: 165 });
  });
});

test("12 divided by 5 leaves two places, a rest of 2 and one spare", () => {
  const input = SHELTER_INPUTS.withRest;
  [
    { label: copy.benchmark, figure: "5" },
    { label: copy.capacity, figure: "2" },
    { label: copy.demand, figure: "1" },
    { label: copy.shortfall, figure: "0" },
    { label: copy.spare, figure: "1" },
  ].forEach((told) => {
    _assertTold({ ...told, input, frame: 165 });
  });
  const rest = `2 ${copy.areaUnit}`;
  timingThemes.forEach((themeName) => {
    const shot = { label: rest, input, themeName };
    assert.equal(_countLabel({ ...shot, frame: 90.75 }), 0, themeName);
    assert.equal(_countLabel({ ...shot, frame: 103 }), 1, themeName);
  });
  assert.equal(
    getTexts(draw({ frame: 103, input })).find((text) => {
      return text.label === rest;
    })!.opacity,
    1,
  );
});

test("8.03 square metres at 0.73 for each place are 11 places and no rest", () => {
  const input: Input = {
    ...SHELTER_INPUTS.default,
    floorTiles: SHELTER_INPUTS.default.floorTiles.slice(0, 4).map((tile) => {
      return { ...tile, role: tile.id === "a" ? "sleeping" : "closed" };
    }),
    areaPerTile: 8.03,
    illustrativeAreaPerPlace: 0.73,
  };
  _assertTold({ label: copy.capacity, figure: "11", input, frame: 165 });
  const markup = draw({ frame: 165, input });
  assert.deepEqual(getInkOf({ markup, attribute: "data-rest-piece" }), []);
  assert.ok(
    getTexts(markup).every(({ label }) => {
      return !label.endsWith(` ${copy.areaUnit}`);
    }),
  );
});

test("with nobody registered all places are spare", () => {
  const input = { ...SHELTER_INPUTS.default, registeredPeople: 0 };
  [
    { label: copy.demand, figure: "0" },
    { label: copy.shortfall, figure: "0" },
    { label: copy.spare, figure: "6" },
  ].forEach((told) => {
    _assertTold({ ...told, input, frame: 165 });
  });
});

test("480 places are told in the table and on the ruler, with 440 spare", () => {
  const input = SHELTER_INPUTS.maxPlaces;
  _assertTold({ label: copy.capacity, figure: "480", input, frame: 165 });
  _assertTold({ label: copy.spare, figure: "440", input, frame: 165 });
  assert.equal(_countLabel({ frame: 90.75, label: "480", input }), 0);
  assert.equal(_countLabel({ frame: 165, label: "480", input }), 2);
});

test("every tile stays in its first place on every quarter frame", () => {
  SHELTER_INPUT_NAMES.forEach((name) => {
    const input = SHELTER_INPUTS[name];
    const first = getTiles(draw({ frame: 12, input }));
    assert.equal(first.size, input.floorTiles.length, name);
    const frames =
      name === "default"
        ? getQuarterFrames({ from: 12, to: 165 })
        : [39, 40, 55, 69, 83, 96, 103, 123, 124, 165];
    frames.forEach((frame) => {
      const tiles = getTiles(draw({ frame, input }));
      [...first].forEach(([id, box]) => {
        assert.deepEqual(tiles.get(id), box, `${name} f${frame} ${id}`);
      });
    });
  });
});

test("the other roles step back from f40 on and are quiet by f60", () => {
  timingThemes.forEach((themeName) => {
    const getColors = (frame: number): string[] => {
      const markup = draw({ frame, themeName });
      return getInkOf({ markup, attribute: "data-floor-tile" }).map(
        ({ color }) => {
          return color;
        },
      );
    };
    const first = getColors(12);
    assert.deepEqual(getColors(39.75), first, themeName);
    assert.notDeepEqual(getColors(44), first, themeName);
    assert.notDeepEqual(getColors(60), first, themeName);
    assert.deepEqual(getColors(60), getColors(165), themeName);
  });
});

test("the ruler is cut into places after the area per place was told", () => {
  const countPlaces = ({
    frame,
    themeName,
  }: Readonly<{ frame: number; themeName: string }>): number => {
    const markup = draw({ frame, themeName });
    return new Set(
      getInkOf({ markup, attribute: "data-place" }).map(({ data }) => {
        return data["data-place"];
      }),
    ).size;
  };
  timingThemes.forEach((themeName) => {
    const counts = getQuarterFrames({ from: 69, to: 91 }).map((frame) => {
      return countPlaces({ frame, themeName });
    });
    assert.equal(countPlaces({ frame: 81.75, themeName }), 0, themeName);
    counts.forEach((count, index) => {
      assert.ok(count >= (counts[index - 1] ?? 0), `${themeName} ${index}`);
    });
    [91, 103, 150].forEach((frame) => {
      assert.equal(
        countPlaces({ frame, themeName }),
        6,
        `${themeName} f${frame}`,
      );
    });
  });
});

test("nothing changes from f124 to the loop fade", () => {
  SHELTER_INPUT_NAMES.forEach((name) => {
    const input = SHELTER_INPUTS[name];
    const settled = draw({ frame: 150, input });
    [124, 130, 141.25, 165, 167].forEach((frame) => {
      assert.equal(draw({ frame, input }), settled, `${name} f${frame}`);
    });
  });
  timingThemes.forEach((themeName) => {
    assert.equal(
      draw({ frame: 124, themeName }),
      draw({ frame: 150, themeName }),
      themeName,
    );
  });
});

test("switching the outline off removes it on f36 and nothing else", () => {
  const input = { ...SHELTER_INPUTS.default, keepGrossOutline: false };
  const getOutline = (shot: Readonly<{ frame: number; input?: Input }>) => {
    return getInkOf({ markup: draw(shot), attribute: "data-gross-outline" });
  };
  assert.ok(getOutline({ frame: 35.75, input }).length > 0);
  assert.deepEqual(getOutline({ frame: 36, input }), []);
  assert.deepEqual(getOutline({ frame: 165, input }), []);
  assert.ok(getOutline({ frame: 165 }).length > 0);
  const getLabels = (shot: Readonly<{ frame: number; input?: Input }>) => {
    return getTexts(draw(shot)).map(({ label, left, top }) => {
      return { label, left, top };
    });
  };
  [40, 69, 103, 165].forEach((frame) => {
    assert.deepEqual(getLabels({ frame, input }), getLabels({ frame }));
  });
});
