import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import {
  getWordsFromMarkup,
  type Word,
} from "../../GroupedValuePicker/__tests__/listWordClashes";
import { getLetterBoxFromDrawnText } from "../../PrivateCaseConversation/__tests__/getLetterBoxFromDrawnText";
import { BUILT_IN_THEMES, CLUSTER_INPUTS, clusterStage } from "./clusterStage";
import { getNameLines } from "./getNameLines";
import type { Input } from "../ClusterEpicurveLink.schema";

/** The numbers of days that a chart may have. */
const DAY_COUNTS = [3, 4, 5, 6];
/** More than twice the space between two words of the same size. */
const CLEAR_GAP = 8;
/** Six days in a row over the end of a year, as numbers. */
const NUMBERS = [
  ["2025", "12", "29"],
  ["2025", "12", "30"],
  ["2025", "12", "31"],
  ["2026", "01", "01"],
  ["2026", "01", "02"],
  ["2026", "01", "03"],
];
const ISO_DATES = NUMBERS.map((parts) => {
  return parts.join("-");
});
/** Dates as different places write them. None of them has a space. */
const NUMERIC_DATES = {
  iso: ISO_DATES,
  slashes: NUMBERS.map(([year, month, day]) => {
    return `${month}/${day}/${year}`;
  }),
  periods: NUMBERS.map(([year, month, day]) => {
    return `${day}.${month}.${year}`;
  }),
};
/** Dates with words, which may stand on several lines. */
const WORDED_DATES = {
  long: [4, 5, 6, 7, 8, 9].map((day) => {
    return `${day} September 2025`;
  }),
  short: CLUSTER_INPUTS.spread.timeBins.map(prop("label")),
};
const WEEKDAYS = CLUSTER_INPUTS.weekdays.timeBins.map(prop("label"));
/** What may stand under the unknown cases, beside the last day. */
const UNKNOWN_NAMES = ["Onset unknown", "Symptom onset not yet known"];

/** Cases on days with these names, some of them without a known day. */
function _getInput({
  names,
  unknown = UNKNOWN_NAMES[0],
}: Readonly<{ names: readonly string[]; unknown?: string }>): Input {
  const { spread } = CLUSTER_INPUTS;
  return {
    ...spread,
    timeBins: names.map((label, index) => {
      return { id: `day-${index}`, label };
    }),
    cases: spread.cases.map((record, index) => {
      const day = index % (names.length + 1);
      return { ...record, onsetBinId: names[day] ? `day-${day}` : null };
    }),
    focusedBinId: null,
    copy: { ...spread.copy, unknown },
  };
}

test("no numeric date is ever split, however many days there are", () => {
  const unknowns = [
    ...UNKNOWN_NAMES,
    "Not documented by anyone",
    "UNSPECIFIED",
  ];
  const split = BUILT_IN_THEMES.flatMap((themeName) => {
    return Object.values(NUMERIC_DATES).flatMap((dates) => {
      return DAY_COUNTS.flatMap((numDays) => {
        const names = dates.slice(0, numDays);
        return unknowns.flatMap((unknown) => {
          const input = _getInput({ names, unknown });
          const lines = getNameLines({ input, themeName });
          return names
            .filter((name) => {
              return !lines.includes(name);
            })
            .map((name) => {
              return `${themeName}, ${numDays} days, ${unknown}: ${name}`;
            });
        });
      });
    });
  });
  assert.deepEqual(split, []);
});

test("one name that is too wide does not split the dates beside it", () => {
  const split = BUILT_IN_THEMES.flatMap((themeName) => {
    return ISO_DATES.flatMap((_, wide) => {
      const names = ISO_DATES.map((date, index) => {
        return index === wide ? "M".repeat(16) : date;
      });
      const lines = getNameLines({ input: _getInput({ names }), themeName });
      return ISO_DATES.filter((date, index) => {
        return index !== wide && !lines.includes(date);
      }).map((date) => {
        return `${themeName}, too wide ${wide}: ${date}`;
      });
    });
  });
  assert.deepEqual(split, []);
});

/** How far apart any two of these names stand that share some height. */
function _getGaps(
  names: readonly Word[],
): Array<{ pair: string; gap: number }> {
  return names.flatMap((name, index) => {
    return names
      .slice(index + 1)
      .filter(({ top, bottom }) => {
        return top < name.bottom && name.top < bottom;
      })
      .map((other) => {
        const pair = `${name.label} | ${other.label}`;
        return { pair, gap: other.left - name.right };
      });
  });
}

/** Every number of days under names of each kind, in each theme. */
const NAMED_DAYS = BUILT_IN_THEMES.flatMap((themeName) => {
  return [
    ...Object.values({ ...NUMERIC_DATES, ...WORDED_DATES }),
    WEEKDAYS,
  ].flatMap((labels) => {
    return DAY_COUNTS.flatMap((numDays) => {
      return UNKNOWN_NAMES.map((unknown) => {
        const input = _getInput({ names: labels.slice(0, numDays), unknown });
        return { themeName, input };
      });
    });
  });
});

test("names side by side leave a clear gap and have one size", () => {
  const narrow = NAMED_DAYS.flatMap(({ themeName, input }) => {
    const markup = clusterStage.draw({ frame: 150, input, themeName });
    const labels = [...input.timeBins.map(prop("label")), input.copy.unknown];
    const where = `${themeName}, ${input.timeBins.length} days`;
    const texts = getDrawnStockPaintFromMarkup(markup).texts.filter((text) => {
      return labels.includes(text.label);
    });
    assert.deepEqual(texts.map(prop("label")), labels, where);
    assert.equal(new Set(texts.map(prop("fontSize"))).size, 1, where);
    const names = texts.map((text) => {
      return { ...getLetterBoxFromDrawnText(text), label: text.label };
    });
    return _getGaps(names).flatMap(({ pair, gap }) => {
      return gap < CLEAR_GAP - 1e-6
        ? [`${where}, ${pair}: ${gap.toFixed(1)}`]
        : [];
    });
  });
  assert.deepEqual([...new Set(narrow)], []);
});

test("dates take no more lines, and no more room, than they need", () => {
  BUILT_IN_THEMES.forEach((themeName) => {
    const four = WORDED_DATES.long.slice(0, 4);
    const lines = getNameLines({
      input: _getInput({ names: four }),
      themeName,
    });
    four.forEach((name) => {
      const dayAndMonth = name.replace(" 2025", "");
      const isTogether = lines.some((line) => {
        return line.startsWith(dayAndMonth);
      });
      assert.ok(isTogether, `${themeName} ${name}`);
    });
    // A date on two lines leaves the words beside it whole.
    const names = [14, 15, 16, 17, 18, 19].map((day) => {
      return `${day} November`;
    });
    [names, ISO_DATES].forEach((dates) => {
      const input = _getInput({ names: dates, unknown: "Not documented" });
      const words = getNameLines({ input, themeName }).flatMap((line) => {
        return line.split(" ");
      });
      ["documented", ...dates.join(" ").split(" ")].forEach((word) => {
        assert.ok(words.includes(word), `${themeName} ${dates[0]}: ${word}`);
      });
    });
    const input = _getInput({ names, unknown: "Not documented" });
    const markup = clusterStage.draw({ frame: 150, input, themeName });
    const drawn = getWordsFromMarkup(markup).filter(({ label }) => {
      return [names[5], "Not documented"].includes(label);
    });
    assert.equal(drawn.length, 2, themeName);
    _getGaps(drawn).forEach(({ pair, gap }) => {
      assert.ok(gap >= CLEAR_GAP, `${themeName} ${pair}: ${gap}`);
    });
  });
});
