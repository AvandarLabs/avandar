import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import { isOverlapping } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  BUILT_IN_THEMES,
  CLUSTER_INPUTS,
  clusterStage,
  getGuides,
  getMiddle,
  getPointsAlong,
  getUnits,
  getWords,
} from "./clusterStage";
import type { Input } from "../ClusterEpicurveLink.schema";

const { draw } = clusterStage;

/** The lines of a text, whose letters may each be painted on their own. */
function _getLines(spans: string): string[] {
  const letters = [
    ...spans.matchAll(/<tspan[^>]* (d?y="[^"]*")[^>]*>([^<]*)<\/tspan>/g),
  ];
  return letters
    .reduce<Array<{ y: string; line: string }>>((lines, [, y, letter]) => {
      const last = lines[lines.length - 1];
      return last && last.y === y && y.startsWith("y")
        ? [...lines.slice(0, -1), { y, line: last.line + letter }]
        : [...lines, { y, line: letter }];
    }, [])
    .map(({ line }) => {
      return line.trim();
    });
}

/** The lines of all names of a frame. */
function _getNameLines(
  shot: Readonly<{ input: Input; themeName: string }>,
): string[] {
  return [
    ...draw({ ...shot, frame: 150 }).matchAll(
      /<text[^>]*>(<tspan.*?)<\/text>/g,
    ),
  ].flatMap(([, spans]) => {
    return _getLines(spans);
  });
}

test("day names keep words that fit their column whole", () => {
  const { spread } = CLUSTER_INPUTS;
  const days = ["Monday", "Tuesday", "Friday", "Sunday", "January", "August"];
  const input = {
    ...spread,
    timeBins: spread.timeBins.map((bin, index) => {
      return { ...bin, label: days[index] };
    }),
  };
  BUILT_IN_THEMES.forEach((themeName) => {
    const lines = _getNameLines({ input: spread, themeName });
    ["March", "2025"].forEach((word) => {
      const numWhole = lines.filter((line) => {
        return line.split(" ").includes(word);
      }).length;
      assert.ok(numWhole >= 6, `${themeName} ${word} ${numWhole}`);
    });
    const names = _getNameLines({ input, themeName });
    days.forEach((day) => {
      assert.ok(names.includes(day), `${themeName} ${day}`);
    });
  });
});

const WEEK = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

/** Cases on some days of a week, from any of its days on, and one unknown. */
function _getWeekInput({
  numDays,
  first,
}: Readonly<{ numDays: number; first: number }>): Input {
  return {
    ...CLUSTER_INPUTS.spread,
    timeBins: Array.from({ length: numDays }, (_, index) => {
      return { id: `day-${index}`, label: WEEK[(first + index) % 7] };
    }),
    cases: CLUSTER_INPUTS.spread.cases.map((record, index) => {
      const day = index % (numDays + 1);
      return { ...record, onsetBinId: day < numDays ? `day-${day}` : null };
    }),
    focusedBinId: null,
  };
}

/** Every number of days a chart may have, from each day of a week on. */
const WEEKS = [3, 4, 5, 6].flatMap((numDays) => {
  return WEEK.map((_, first) => {
    return { numDays, first };
  });
});

test("no name of a weekday is ever split, however many days there are", () => {
  BUILT_IN_THEMES.forEach((themeName) => {
    const split = WEEKS.flatMap((week) => {
      const input = _getWeekInput(week);
      const lines = _getNameLines({ input, themeName });
      return input.timeBins.flatMap(({ label }) => {
        return lines.includes(label) ? [] : [`${week.numDays} days: ${label}`];
      });
    });
    assert.deepEqual([...new Set(split)], [], themeName);
  });
});

test("weekdays have one size, stand under their columns and never meet", () => {
  BUILT_IN_THEMES.forEach((themeName) => {
    WEEKS.forEach((week) => {
      const input = _getWeekInput(week);
      const markup = draw({ frame: 150, input, themeName });
      const units = getUnits({ markup, input });
      const all = getWordsFromMarkup(markup);
      const where = `${themeName} ${week.numDays} from ${WEEK[week.first]}`;
      input.timeBins.forEach(({ id, label }) => {
        const words = getWords({ markup, label });
        assert.equal(words.length, 1, `${where} ${label}`);
        const [word] = words;
        const unit = units.find((_, index) => {
          return input.cases[index].onsetBinId === id;
        })!;
        const away = Math.abs(getMiddle(word).x - getMiddle(unit).x);
        assert.ok(away < 1, `${where} ${label} ${away}`);
        assert.ok(word.top > unit.bottom, `${where} ${label}`);
        const met = all.filter((other) => {
          return other.label !== label && isOverlapping(word, other);
        });
        assert.deepEqual(met, [], `${where} ${label}`);
      });
      const texts = getDrawnStockPaintFromMarkup(markup).texts.filter(
        ({ label }) => {
          return WEEK.includes(label);
        },
      );
      assert.equal(texts.length, week.numDays, where);
      assert.equal(new Set(texts.map(prop("fontSize"))).size, 1, where);
      // Up to four days have room side by side.
      const numRows = new Set(texts.map(prop("y"))).size;
      assert.ok(numRows <= (week.numDays > 4 ? 2 : 1), `${where} ${numRows}`);
    });
  });
});

/** Six names of two words, each on a line of its own or on two. */
const TWO_WORD_NAMES = [
  ...[2, 4].map((first) => {
    return Array.from({ length: 6 }, (_, index) => {
      return `${WEEK[(first + index) % 7]} night`;
    });
  }),
  [
    ...Array.from({ length: 5 }, () => {
      return "MMMMMMMM MMMMMMM";
    }),
    "Monday",
  ],
];

test("names of two words keep apart from each other and from the map", () => {
  const { spread } = CLUSTER_INPUTS;
  BUILT_IN_THEMES.forEach((themeName) => {
    TWO_WORD_NAMES.forEach((names) => {
      const input: Input = {
        ...spread,
        timeBins: spread.timeBins.map((bin, index) => {
          return { ...bin, label: names[index] };
        }),
        focusedBinId: null,
        copy: { ...spread.copy, unknown: "Symptom onset not yet known" },
      };
      const where = `${themeName} ${names[0]}`;
      const lines = _getNameLines({ input, themeName }).flatMap((line) => {
        return line.split(" ");
      });
      names
        .join(" ")
        .split(" ")
        .forEach((word) => {
          assert.ok(lines.includes(word), `${where}: ${word}`);
        });
      const words = getWordsFromMarkup(draw({ frame: 150, input, themeName }));
      words.forEach((word, index) => {
        const met = words.slice(index + 1).filter((other) => {
          return isOverlapping(word, other);
        });
        assert.deepEqual(met, [], `${where}: ${word.label}`);
        const isName = names.includes(word.label);
        assert.ok(!isName || word.left >= 292, `${where} ${word.left}`);
      });
    });
  });
});

test("letters move closer before a word is split", () => {
  ["widest-tracking-inter-studio", "inter-studio-type-40-spaced-0.24"].forEach(
    (themeName) => {
      WEEKS.forEach((week) => {
        const input = _getWeekInput(week);
        const lines = _getNameLines({ input, themeName });
        input.timeBins.forEach(({ label }) => {
          const where = `${themeName} ${week.numDays} from ${WEEK[week.first]}`;
          assert.ok(lines.includes(label), `${where} ${label}`);
        });
      });
    },
  );
});

test("a line from a pin low on the map does not cross the first name", () => {
  const places = [
    [65, 93],
    [88, 82],
    [24, 45],
  ];
  const { spread } = CLUSTER_INPUTS;
  const input: Input = {
    ...spread,
    cases: places.map(([x, y], index) => {
      return { ...spread.cases[index], x, y };
    }),
    timeBins: spread.timeBins.map((bin, index) => {
      return { ...bin, label: `${index + 4} September 2025` };
    }),
    investigationCaseIds: ["case-0", "case-1"],
  };
  const markup = draw({ frame: 50, input });
  const [line] = getGuides(markup);
  const [name] = getWords({ markup, label: "4 September 2025" });
  assert.equal(line.id, "case-0");
  const crossed = getPointsAlong(line).filter(({ x, y }) => {
    return x > name.left - 1 && y > name.top - 1 && y < name.bottom + 1;
  });
  assert.deepEqual(crossed, []);
});
